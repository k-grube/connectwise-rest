/* eslint-disable @typescript-eslint/no-var-requires */
const { getAutomateJson } = require('./automate-json')

const automateSchema = getAutomateJson()

const getRefName = (ref = '') => ref.split('/').pop()

const getSchemaTypeFromRef = (ref = '') =>
  ref.includes('requestBodies') ? 'requestBody' : 'schemas'

const registerRefType = (types, ref) => {
  const typeName = getRefName(ref)
  types[typeName] = {
    schemaType: getSchemaTypeFromRef(ref),
  }
  return typeName
}

const toResponseTypeInfo = (typeName, paramsType = typeName) => ({
  returnType: typeMapSanitize(typeName),
  paramsType: typeMapSanitize(paramsType),
})

const getResponseTypeInfo = ({ responses, types }) => {
  if (responses[204]) {
    return toResponseTypeInfo('NoContentResponse')
  }

  const { content } = getSuccessResponse(responses)

  if (responses.default || !content) {
    return toResponseTypeInfo('any')
  }

  const { schema } = content[Object.keys(content).pop()]

  if (schema.items) {
    if (schema.items.$ref) {
      const itemType = registerRefType(types, schema.items.$ref)
      return toResponseTypeInfo(`Array<${itemType}>`, itemType)
    }

    if (schema.items.additionalProperties?.$ref) {
      const itemType = registerRefType(types, schema.items.additionalProperties.$ref)
      return toResponseTypeInfo(`Array<${itemType}>`, itemType)
    }

    if (schema.items.type) {
      return toResponseTypeInfo(`Array<${schema.items.type}>`, schema.items.type)
    }

    if (schema.type) {
      return toResponseTypeInfo(schema.type)
    }
  }

  if (schema.$ref) {
    const ref = schema.$ref

    if (ref.includes('LabTech.Database.ResultSetWithCount')) {
      const schemaName = getRefName(ref)
      const resultSchema = automateSchema.components.schemas[schemaName]
      const resultSetRef = resultSchema.properties.ResultSet.items.$ref
      const itemType = registerRefType(types, resultSetRef)
      return toResponseTypeInfo(`Array<${itemType}>`, itemType)
    }

    const typeName = registerRefType(types, ref)
    return toResponseTypeInfo(typeName)
  }

  return toResponseTypeInfo(schema.type)
}

const getSuccessResponse = (responses) => {
  const codes = Object.keys(responses)
  return responses[codes.find((code) => /^2\d\d$/.test(code)) || codes.pop()]
}

const typeMapSanitize = (input = '') => {
  switch (input) {
    case 'integer':
      return 'number'
    default:
      return sanitizeType(input)
  }
}

// remove invalid var name from the name of the type
const sanitizeType = (input = '') => input.replace(/\./g, '').replace(/\//g, '')
const generateTypeDef = ({ typeName, schemaType }) => {
  let name = sanitizeType(typeName)

  return schemaType === 'schemas'
    ? `/** {@link ${name}} */
export type ${name} = schemas['${typeName}']`
    : `/** {@link ${name}} */
export type ${name} = requestBodies['${typeName}']`
}

/**
 * decipher supplied definition files
 * @param {{}} options
 * @param {string} options.apiName
 * @param {} options.operations
 * @param {'Manage' | 'Automate'} options.generatorType
 */
function generateAPIClass({ apiName, operations = [], generatorType }) {
  // types holder for generating type aliases
  // type Types = Record<string, string>
  // system name, sanitized name
  const types = {}
  const requestBodies = {}
  // whether any operation in this section needs the toFormData helper
  let usedToFormData = false
  // path argument helpers used by this section
  const usedPathHelpers = new Set()

  // First pass: count methodName usage within this section so we can disambiguate
  // collisions (distinct paths with the same stripped operationId).
  const nameCounts = {}
  for (const { methods } of operations) {
    for (const method of Object.keys(methods)) {
      const def = methods[method]
      const base = def.methodName || def.operationId
      nameCounts[base] = (nameCounts[base] || 0) + 1
    }
  }
  const seenNames = new Set()
  function pickEmittedName(base, url, method) {
    if (nameCounts[base] === 1) {
      seenNames.add(base)
      return base
    }
    // Derive a stable suffix from the path + method.
    const suffix = url
      .replace(/{([^}]+)}/g, 'By$1')
      .replace(/[^A-Za-z0-9]+/g, '')
    let candidate = `${base}${suffix.charAt(0).toUpperCase() + suffix.slice(1)}`
    if (method !== 'get') {
      candidate = `${candidate}_${method}`
    }
    let n = 2
    let resolved = candidate
    while (seenNames.has(resolved)) {
      resolved = `${candidate}_${n++}`
    }
    seenNames.add(resolved)
    return resolved
  }

  // loop over each defined operation for this module
  const functions = operations.map(({ url, methods }) =>
    Object.keys(methods)
      .map((method) => {
        const { responses, operationId, methodName, parameters = [], requestBody } = methods[method]
        // Automate: `methodName` is the section-local name (e.g. getClientList).
        // Manage: only `operationId` is present; use it directly.
        const baseName = methodName || operationId
        const emittedName = pickEmittedName(baseName, url, method)
        const queryParams = parameters.filter(({ in: in_ }) => in_ === 'query')
        const pathParams = parameters.filter(({ in: in_ }) => in_ === 'path')

        // store generated names/types
        const functionParams = [] // args to the class function
        const requestParams = [] // args to this.request
        let bodyParam = {}
        let isMultipart = false

        // generally if a post command is defined
        if (requestBody) {
          if (requestBody.content && requestBody.content['application/json']) {
            const schema = requestBody.content['application/json'].schema
            if (schema.type === 'array') {
              if (schema.items) {
                const ref = schema.items.$ref
                const tempName = ref.split('/').pop()
                bodyParam.type = `Array<${tempName}>`
                bodyParam.name = tempName.charAt(0).toLowerCase() + tempName.slice(1) + 's'

                types[tempName] = {
                  schemaType: ref.includes('requestBodies') ? 'requestBody' : 'schemas',
                }
              }
            } else if (schema.$ref) {
              const ref = schema.$ref
              bodyParam.type = ref.split('/').pop()
              if (requestBody.description && /^[A-Za-z_$][\w$]*$/.test(requestBody.description)) {
                bodyParam.name = requestBody.description
              } else {
                bodyParam.name = bodyParam.type.split('.').pop()
              }
              types[bodyParam.type] = {
                schemaType: ref.includes('requestBodies') ? 'requestBody' : 'schemas',
              }
              // if clause for MonitorAlertSuspensions_PostSuspension
            } else if (!schema.description) {
              bodyParam.type = schema.type === 'object' ? 'Record<string, unknown>' : schema.type
              bodyParam.name = schema.type
            }
          } else if (requestBody.content && requestBody.content['multipart/form-data']) {
            isMultipart = true
            const schema = requestBody.content['multipart/form-data'].schema
            if (schema.$ref) {
              const ref = schema.$ref
              bodyParam.type = ref.split('/').pop()
              bodyParam.name = bodyParam.type.charAt(0).toLowerCase() + bodyParam.type.slice(1)
              types[bodyParam.type] = {
                schemaType: ref.includes('requestBodies') ? 'requestBody' : 'schemas',
              }
            } else {
              // inline schema, treat as generic record
              bodyParam.type = 'Record<string, unknown>'
              bodyParam.name = 'formData'
            }
          } else if (requestBody.$ref) {
            const ref = requestBody.$ref
            // make sensible names by splitting the generated refs
            bodyParam.name = requestBody.$ref.split('/').pop().split('.').pop().split('_').pop()
            bodyParam.type = requestBody.$ref.split('/').pop()
            types[bodyParam.type] = {
              schemaType: ref.includes('requestBodies') ? 'requestBody' : 'schemas',
            }
          } else {
            bodyParam.name = requestBody.description
            bodyParam.type = 'object'
          }

          bodyParam.name = sanitizeType(bodyParam.name)
        }

        // Drop path params whose `{name}` placeholder doesn't actually appear in
        // the URL template. Some upstream specs declare a path param that isn't
        // referenced anywhere in the URL, producing an unused function argument.
        const referencedPathParams = pathParams.filter((p) => url.includes(`{${p.name}}`))
        if (referencedPathParams.length > 0) {
          referencedPathParams.forEach((parameter) => {
            let tsType
            const schema = parameter.schema || {}
            if (schema.$ref) {
              const refName = schema.$ref.split('/').pop()
              tsType = sanitizeType(refName)
              types[refName] = {
                schemaType: schema.$ref.includes('requestBodies') ? 'requestBody' : 'schemas',
              }
            } else if (schema.type === 'array' && schema.items) {
              if (schema.items.$ref) {
                const refName = schema.items.$ref.split('/').pop()
                tsType = `Array<${sanitizeType(refName)}>`
                types[refName] = {
                  schemaType: schema.items.$ref.includes('requestBodies') ? 'requestBody' : 'schemas',
                }
              } else {
                tsType = `Array<${typeMapSanitize(schema.items.type || 'unknown')}>`
              }
            } else {
              tsType = typeMapSanitize(schema.type) || 'unknown'
            }
            functionParams.push(`${parameter.name}: ${tsType}`)
          })
        }
        // Check each path argument at runtime, as untyped callers can pass any
        // value and the URL parser would resolve one like `..` to another path.
        const methodPathHelpers = new Set()
        const pathTemplate = url.replaceAll(/{(.+?)}/g, (placeholder, name, offset) => {
          const schema = referencedPathParams.find((p) => p.name === name)?.schema ?? {}
          // A referenced or composite schema needs its own check, even beside a type.
          const inline = !['$ref', 'allOf', 'anyOf', 'oneOf', 'not'].some((key) => key in schema)
          const type = inline ? schema.type : undefined
          const helper =
            type === 'integer' ? 'integerPathParam' : type === 'string' ? 'stringPathParam' : null
          if (!helper) {
            throw new Error(`No check for path parameter ${name} of ${method} ${url}`)
          }
          const end = offset + placeholder.length
          if (type === 'string' && (url[offset - 1] !== '/' || (url[end] ?? '/') !== '/')) {
            // Its check keeps a whole segment apart, not part of one.
            throw new Error(`Path parameter ${name} of ${method} ${url} shares its segment`)
          }
          methodPathHelpers.add(helper)
          return `\${${helper}('${name}', ${name})}`
        })
        requestParams.push(`path: \`${pathTemplate}\``)
        requestParams.push(`method: '${method}'`)

        if (
          generatorType === 'Manage' &&
          method === 'post' &&
          url === '/system/members/{memberIdentifier}/tokens'
        ) {
          requestParams.push(`headers: { 'x-cw-usertype': 'member' }`)
        }

        if (requestBody) {
          if (isMultipart) {
            usedToFormData = true
            // accept either the typed shape or a pre-built FormData; convert at runtime
            functionParams.push(
              `${bodyParam.name}: ${typeMapSanitize(bodyParam.type)} | FormData`,
            )
            requestParams.push(
              `data: ${bodyParam.name} instanceof FormData ? ${bodyParam.name} : toFormData(${bodyParam.name} as Record<string, unknown>)`,
            )
            requestParams.push(`contentType: 'multipart'`)
          } else {
            functionParams.push(`${bodyParam.name}: ${typeMapSanitize(bodyParam.type)}`)
            requestParams.push(`data: ${bodyParam.name}`)
          }
        }

        let responseTypeHint = null
        const responseTypeInfo = getResponseTypeInfo({ responses, types })
        let returnType = responseTypeInfo.returnType

        const response = getSuccessResponse(responses)
        const content = response?.content

        // Detect non-JSON response content types and emit a responseType hint.
        // Binary hints also override the schema's return type (spec says
        // string/binary, runtime hands back a Buffer).
        if (content) {
          const contentTypes = Object.keys(content)
          if (contentTypes.includes('application/pdf')) {
            responseTypeHint = 'arraybuffer'
            returnType = 'PDFResponse'
          } else if (contentTypes.includes('application/octet-stream')) {
            responseTypeHint = 'arraybuffer'
            returnType = 'OctetStreamResponse'
          } else if (contentTypes.includes('text/html')) {
            responseTypeHint = 'text'
            returnType = 'HTMLResponse'
          }
        }

        if (!returnType) {
          returnType = 'any'
        }

        if (responseTypeHint) {
          requestParams.push(`responseType: '${responseTypeHint}'`)
        }

        if (queryParams.length > 0) {
          const commonParametersType =
            generatorType === 'Manage'
              ? `CommonParameters<${responseTypeInfo.paramsType}>`
              : 'CommonParameters'
          functionParams.push(`params: ${commonParametersType} = {}`)
          requestParams.push(`params`)
        }

        // An argument named as a check the method calls would hide it.
        for (const param of functionParams) {
          const name = param.split(':')[0]
          if (methodPathHelpers.has(name)) {
            throw new Error(`Argument ${name} of ${method} ${url} hides its check`)
          }
        }
        methodPathHelpers.forEach((helper) => usedPathHelpers.add(helper))

        return `
   ${emittedName}(${functionParams.map((param) => param).join(', ')}): Promise<${returnType}> {
    return this.request({
      ${requestParams.map((param) => param).join(', ')}
    })
   }`
      })
      .join('\n'),
  )

  // use true/false map to generate required types for this module
  const typeDefs = Object.keys(
    // sort keys to order imports
    Object.keys(types)
      .sort()
      .reduce((obj, key) => {
        obj[key] = types[key]
        return obj
      }, {}),
  ).map((type) => generateTypeDef({ typeName: type, schemaType: types[type].schemaType }))

  const baseImports = [`${generatorType}BaseAPI`]
  if (usedToFormData) {
    baseImports.push('toFormData')
  }
  baseImports.push(...[...usedPathHelpers].sort())

  // Only import helper types actually referenced by the emitted functions.
  const joinedFns = functions.join('\n')
  const helperCandidates = ['NoContentResponse', 'OctetStreamResponse', 'PDFResponse', 'HTMLResponse']
  const usedHelpers = helperCandidates.filter((h) => joinedFns.includes(h))
  const helperImport = usedHelpers.length
    ? `import { ${usedHelpers.join(', ')} } from '../types'\n`
    : ''

  // Only import CommonParameters when a method actually takes query params.
  const commonParamsUsed = joinedFns.includes('CommonParameters')
  const commonParamsImport = commonParamsUsed
    ? generatorType === 'Manage'
      ? "import { CommonParameters } from '../ManageAPI'\n"
      : "import { CommonParameters } from '../AutomateAPI'\n"
    : ''

  // Automate sections use both `schemas` and `requestBodies` type aliases; Manage
  // only uses `schemas`. Only emit the aliases when any typeDef references them.
  const schemasUsed = typeDefs.some((d) => d.includes("schemas['"))
  const requestBodiesUsed =
    generatorType === 'Automate' && typeDefs.some((d) => d.includes("requestBodies['"))

  return `/* This file was auto-generated, do not manually edit. */
import { ${baseImports.join(', ')} } from '../BaseAPI'
${schemasUsed || requestBodiesUsed ? `import { components } from '../${generatorType}Types'\n` : ''}${commonParamsImport}${helperImport}${schemasUsed ? `type schemas = components['schemas']\n` : ''}${
    requestBodiesUsed ? `type requestBodies = components['requestBodies']\n` : ''
  }${typeDefs.join('\n')}

/**
 * ${apiName} module
 * @public
 */
export class ${apiName}API extends ${generatorType}BaseAPI {
  ${functions.join('\n')}
}
  `
}

module.exports = {
  generateAPIClass,
}
