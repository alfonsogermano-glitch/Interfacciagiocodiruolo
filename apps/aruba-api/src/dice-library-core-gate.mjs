import {createCustomDieService} from './custom-die-service.mjs';
import {createDiceLibraryService} from './dice-library-service.mjs';
import {createDiceFaceImageService} from './dice-face-image-service.mjs';
// Core API only; does NOT advertise full Custom dice/image/UI restoration.
export async function createDiceLibraryCore({flag,pool,campaigns,diceFormulas}){
 if(flag!==undefined&&flag!==''&&flag!=='true'&&flag!=='false')
  throw Error('Unsupported AUTH_VTT_DICE_LIBRARY_CORE_ENABLED value');
 if(flag!=='true')return null;
 if(!campaigns||!diceFormulas)throw Error('Dice library core requires campaigns and dice formulas');
 const {rows}=await pool.query(`SELECT
  to_regclass('hollowgate_vtt.custom_dice') IS NOT NULL AND
  to_regclass('hollowgate_vtt.dice_library_folders') IS NOT NULL AND
  to_regprocedure('hollowgate_vtt.save_member_custom_die_core(uuid,uuid,uuid,jsonb,boolean)') IS NOT NULL AND
  to_regprocedure('hollowgate_vtt.move_member_dice_library_node(uuid,uuid,text,uuid,uuid,integer)') IS NOT NULL AND
  to_regprocedure('hollowgate_vtt.create_member_custom_die_in_folder(uuid,uuid,uuid,jsonb,uuid)') IS NOT NULL AND
  to_regprocedure('hollowgate_vtt.create_dice_formula_in_folder(uuid,uuid,text,jsonb,boolean,text,uuid)') IS NOT NULL AND
  to_regprocedure('hollowgate_vtt.delete_member_dice_folder(uuid,uuid,uuid,boolean)') IS NOT NULL AS installed`);
 if(rows[0]?.installed!==true)throw Error('Dice library core requires dice SQL 002 and 003 before activation');
 return {customDice:createCustomDieService({pool,faceImagesEnabled:false}),library:createDiceLibraryService({pool})};
}
// Images stay unavailable unless BOTH the core and migration 005 are present.
// This is deliberately a separate gate; it is not implied by library access.
export async function createDiceFaceImageGate({flag,pool,core}){
 if(flag!==undefined&&flag!==''&&flag!=='true'&&flag!=='false')
  throw Error('Unsupported AUTH_VTT_DICE_FACE_IMAGES_ENABLED value');
 if(flag!=='true')return null;
 if(!core)throw Error('Dice face images require the native dice library core');
 const {rows}=await pool.query(`SELECT
   to_regclass('hollowgate_vtt.dice_face_publications') IS NOT NULL AND
   to_regclass('hollowgate_vtt.note_dice_face_links') IS NOT NULL AND
   to_regprocedure('hollowgate_vtt.sync_note_dice_faces(uuid,uuid,uuid,jsonb)') IS NOT NULL AND
   to_regprocedure('hollowgate_vtt.publish_inserted_chat_dice_faces()') IS NOT NULL AND
   EXISTS(SELECT 1 FROM pg_trigger WHERE tgrelid=to_regclass('hollowgate_vtt.campaign_chat_messages')
    AND tgname='campaign_chat_publish_dice_faces' AND tgenabled='O' AND NOT tgisinternal) AND
  to_regprocedure('hollowgate_vtt.read_member_dice_face(uuid,uuid,uuid)') IS NOT NULL AS installed`);
 if(rows[0]?.installed!==true)throw Error('Dice face images require dice SQL 004 and 005 plus 006 before activation');
 const images=createDiceFaceImageService({pool});
 return {images,customDice:createCustomDieService({pool,faceImagesEnabled:true})};
}
