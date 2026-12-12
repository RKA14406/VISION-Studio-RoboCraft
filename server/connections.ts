import type { ConnectedAdapter,ConnectionRef } from '../src/contracts/execution.ts'
import {RequestError} from './validation.ts'

/** The future broker owns account revision lookup and can wire checked adapters here. */
export function authorizedConnection(company:string,expectedRevision:number,operation:string,
  connection:ConnectionRef|null,adapter:ConnectedAdapter|undefined) {
  if(!connection||connection.companyId!==company||connection.revoked||connection.revision!==expectedRevision)
    throw new RequestError('Connection is not authorized for this company and revision.',403)
  if(!adapter||!adapter.validateConnection(connection,operation))
    throw new RequestError('External provider execution is unavailable.',409)
  return connection
}
