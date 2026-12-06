/* This file was auto-generated, do not manually edit. */
import { AutomateBaseAPI, integerPathParam } from '../BaseAPI'
import { components } from '../AutomateTypes'
import { CommonParameters } from '../AutomateAPI'
import { NoContentResponse } from '../types'
type schemas = components['schemas']
type requestBodies = components['requestBodies']
/** {@link LabTechRESTApiModelsPatchOperationArray} */
export type LabTechRESTApiModelsPatchOperationArray =
  requestBodies['LabTech.RESTApi.Models.PatchOperationArray']
/** {@link LabTechRESTApiRpcContractsNewProbeConfiguration} */
export type LabTechRESTApiRpcContractsNewProbeConfiguration =
  schemas['LabTech.RESTApi.RpcContracts.NewProbeConfiguration']
/** {@link LabTechRepositoriesMySQLDomainModelsNetworkProbeEncryptionMethod} */
export type LabTechRepositoriesMySQLDomainModelsNetworkProbeEncryptionMethod =
  schemas['LabTech.Repositories.MySQL.Domain.Models.NetworkProbe.EncryptionMethod']
/** {@link LabTechRepositoriesMySQLDomainModelsNetworkProbeHashMethod} */
export type LabTechRepositoriesMySQLDomainModelsNetworkProbeHashMethod =
  schemas['LabTech.Repositories.MySQL.Domain.Models.NetworkProbe.HashMethod']
/** {@link LabTechRepositoriesMySQLDomainModelsNetworkProbeProbeConfiguration} */
export type LabTechRepositoriesMySQLDomainModelsNetworkProbeProbeConfiguration =
  schemas['LabTech.Repositories.MySQL.Domain.Models.NetworkProbe.ProbeConfiguration']
/** {@link LabTechRepositoriesMySQLDomainModelsNetworkProbeProbeConfigurationCredentials} */
export type LabTechRepositoriesMySQLDomainModelsNetworkProbeProbeConfigurationCredentials =
  schemas['LabTech.Repositories.MySQL.Domain.Models.NetworkProbe.ProbeConfigurationCredentials']
/** {@link LabTechRepositoriesMySQLDomainModelsNetworkProbeProbeSnmpConfiguration} */
export type LabTechRepositoriesMySQLDomainModelsNetworkProbeProbeSnmpConfiguration =
  schemas['LabTech.Repositories.MySQL.Domain.Models.NetworkProbe.ProbeSnmpConfiguration']
/** {@link LabTechRepositoriesMySQLDomainModelsNetworkProbeScanFrequency} */
export type LabTechRepositoriesMySQLDomainModelsNetworkProbeScanFrequency =
  schemas['LabTech.Repositories.MySQL.Domain.Models.NetworkProbe.ScanFrequency']
/** {@link LabTechRepositoriesMySQLDomainModelsNetworkProbeStatusScanNetworkPortOption} */
export type LabTechRepositoriesMySQLDomainModelsNetworkProbeStatusScanNetworkPortOption =
  schemas['LabTech.Repositories.MySQL.Domain.Models.NetworkProbe.StatusScanNetworkPortOption']
/** {@link LabTechRepositoriesMySQLDomainModelsProbeEvent} */
export type LabTechRepositoriesMySQLDomainModelsProbeEvent =
  schemas['LabTech.Repositories.MySQL.Domain.Models.ProbeEvent']
/** {@link LabTechRepositoriesMySQLDomainModelsProbeEventLevel} */
export type LabTechRepositoriesMySQLDomainModelsProbeEventLevel =
  schemas['LabTech.Repositories.MySQL.Domain.Models.ProbeEventLevel']

/**
 * Probe module
 * @public
 */
export class ProbeAPI extends AutomateBaseAPI {
  getProbeConfiguration(
    locationId: number,
    params: CommonParameters = {},
  ): Promise<LabTechRepositoriesMySQLDomainModelsNetworkProbeProbeConfiguration> {
    return this.request({
      path: `/api/v1/Locations/${integerPathParam('locationId', locationId)}/ProbeConfiguration`,
      method: 'get',
      params,
    })
  }

  postProbeConfiguration(
    locationId: number,
    NewProbeConfiguration: LabTechRESTApiRpcContractsNewProbeConfiguration,
  ): Promise<LabTechRepositoriesMySQLDomainModelsNetworkProbeProbeConfiguration> {
    return this.request({
      path: `/api/v1/Locations/${integerPathParam('locationId', locationId)}/ProbeConfiguration`,
      method: 'post',
      data: NewProbeConfiguration,
    })
  }

  deleteProbeConfiguration(locationId: number): Promise<NoContentResponse> {
    return this.request({
      path: `/api/v1/Locations/${integerPathParam('locationId', locationId)}/ProbeConfiguration`,
      method: 'delete',
    })
  }

  patchProbeConfiguration(
    locationId: number,
    PatchOperationArray: LabTechRESTApiModelsPatchOperationArray,
  ): Promise<LabTechRepositoriesMySQLDomainModelsNetworkProbeProbeConfiguration> {
    return this.request({
      path: `/api/v1/Locations/${integerPathParam('locationId', locationId)}/ProbeConfiguration`,
      method: 'patch',
      data: PatchOperationArray,
    })
  }

  upgradeProbe(locationId: number, params: CommonParameters = {}): Promise<NoContentResponse> {
    return this.request({
      path: `/api/v1/Locations/${integerPathParam('locationId', locationId)}/UpgradeProbe`,
      method: 'post',
      params,
    })
  }

  getProbeEventLevelList(
    params: CommonParameters = {},
  ): Promise<Array<LabTechRepositoriesMySQLDomainModelsProbeEventLevel>> {
    return this.request({
      path: `/api/v1/Lookups/ProbeEventLevels`,
      method: 'get',
      params,
    })
  }

  getScanFrequencyList(
    params: CommonParameters = {},
  ): Promise<Array<LabTechRepositoriesMySQLDomainModelsNetworkProbeScanFrequency>> {
    return this.request({
      path: `/api/v1/Lookups/ScanFrequencies`,
      method: 'get',
      params,
    })
  }

  getSnmpEncryptionMethodList(
    params: CommonParameters = {},
  ): Promise<Array<LabTechRepositoriesMySQLDomainModelsNetworkProbeEncryptionMethod>> {
    return this.request({
      path: `/api/v1/Lookups/SnmpEncryptionMethods`,
      method: 'get',
      params,
    })
  }

  getSnmpHashMethodList(
    params: CommonParameters = {},
  ): Promise<Array<LabTechRepositoriesMySQLDomainModelsNetworkProbeHashMethod>> {
    return this.request({
      path: `/api/v1/Lookups/SnmpHashMethods`,
      method: 'get',
      params,
    })
  }

  getStatusScanNetworkPortOptionList(
    params: CommonParameters = {},
  ): Promise<Array<LabTechRepositoriesMySQLDomainModelsNetworkProbeStatusScanNetworkPortOption>> {
    return this.request({
      path: `/api/v1/Lookups/StatusScanNetworkPortOptions`,
      method: 'get',
      params,
    })
  }

  getAgentPushCredentialsList(
    probeConfigurationId: number,
    params: CommonParameters = {},
  ): Promise<Array<LabTechRepositoriesMySQLDomainModelsNetworkProbeProbeConfigurationCredentials>> {
    return this.request({
      path: `/api/v1/ProbeConfiguration/${integerPathParam('probeConfigurationId', probeConfigurationId)}/AgentPushCredentials`,
      method: 'get',
      params,
    })
  }

  putAgentPushCredentialsList(
    probeConfigurationId: number,
    labTechRepositoriesMySQLDomainModelsNetworkProbeProbeConfigurationCredentialss: Array<LabTechRepositoriesMySQLDomainModelsNetworkProbeProbeConfigurationCredentials>,
  ): Promise<Array<LabTechRepositoriesMySQLDomainModelsNetworkProbeProbeConfigurationCredentials>> {
    return this.request({
      path: `/api/v1/ProbeConfiguration/${integerPathParam('probeConfigurationId', probeConfigurationId)}/AgentPushCredentials`,
      method: 'put',
      data: labTechRepositoriesMySQLDomainModelsNetworkProbeProbeConfigurationCredentialss,
    })
  }

  deleteAgentPushCredentials(probeConfigurationId: number): Promise<NoContentResponse> {
    return this.request({
      path: `/api/v1/ProbeConfiguration/${integerPathParam('probeConfigurationId', probeConfigurationId)}/AgentPushCredentials`,
      method: 'delete',
    })
  }

  getProbeSnmpConfigurationAsync(
    probeConfigurationId: number,
    params: CommonParameters = {},
  ): Promise<LabTechRepositoriesMySQLDomainModelsNetworkProbeProbeSnmpConfiguration> {
    return this.request({
      path: `/api/v1/ProbeConfiguration/${integerPathParam('probeConfigurationId', probeConfigurationId)}/SnmpConfiguration`,
      method: 'get',
      params,
    })
  }

  patchProbeSnmpConfigurationAsync(
    probeConfigurationId: number,
    PatchOperationArray: LabTechRESTApiModelsPatchOperationArray,
  ): Promise<LabTechRepositoriesMySQLDomainModelsNetworkProbeProbeSnmpConfiguration> {
    return this.request({
      path: `/api/v1/ProbeConfiguration/${integerPathParam('probeConfigurationId', probeConfigurationId)}/SnmpConfiguration`,
      method: 'patch',
      data: PatchOperationArray,
    })
  }

  enableProbe(
    computerId: number,
  ): Promise<LabTechRepositoriesMySQLDomainModelsNetworkProbeProbeConfiguration> {
    return this.request({
      path: `/api/v1/ProbeConfiguration/EnableProbe/${integerPathParam('computerId', computerId)}`,
      method: 'post',
    })
  }

  getProbeEventList(
    params: CommonParameters = {},
  ): Promise<Array<LabTechRepositoriesMySQLDomainModelsProbeEvent>> {
    return this.request({
      path: `/api/v1/ProbeEvents`,
      method: 'get',
      params,
    })
  }
}
