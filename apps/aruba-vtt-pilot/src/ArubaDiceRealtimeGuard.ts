// Fail-closed legacy transport shim, NOT a validator for Aruba snapshots.
// No payload from the unsupported Supabase relay is accepted.
// Secret rolls remain local until an authorized GM transport exists.
import type {RollResult} from '../../../src/app/components/session/dice/diceTypes';
export function isRollResultPayload(_value:unknown):_value is RollResult{
 return false;
}
export async function sendSecretRollToGm():Promise<void>{
 throw Error('Il tiro segreto resta locale finché non esiste un trasporto GM autorizzato.');
}
