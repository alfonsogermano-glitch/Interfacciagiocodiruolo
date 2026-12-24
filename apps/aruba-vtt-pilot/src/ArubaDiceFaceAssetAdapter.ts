// Native replacement for the legacy Supabase dice-face asset service.
// Uploads happen only in the current campaign; only a pending lease can be
// removed by this module. Published faces keep their canonical bytes server-side.
import {prepareDiceFaceImage,uploadPreparedDiceFace} from './dice-face-image-client.mjs';
import {getArubaDiceScope} from './ArubaDiceScope.tsx';
import {createScopedDiceFaceUploader} from './dice-face-upload-scope.mjs';
export async function normalizeDiceFaceImage(file:File){return (await prepareDiceFaceImage(file)).blob;}
export const uploadDiceFaceAsset=createScopedDiceFaceUploader({
 getScope:getArubaDiceScope,prepare:prepareDiceFaceImage,
 upload:(campaign:string,die:string,prepared:unknown)=>uploadPreparedDiceFace(fetch,campaign,die,prepared),
});
export async function removeDiceFaceAsset(_assetPath:string){
 // Published faces are retained. A canonical path cannot identify a lease;
 // callers must use the per-upload release callback instead.
}
