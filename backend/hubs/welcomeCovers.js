import cloudinary from 'cloudinary';
import {Settings} from './models.js';
import {normalizeWelcomeCovers} from './welcomeRules.js';
import {integer,fail} from './rules.js';
import {decodeProof} from '../utils/orderRules.js';
export async function saveWelcomeCovers(req,res){
 const welcomeCovers=normalizeWelcomeCovers(req.body.covers),revision=integer(req.body.revision,0,1e9);
 let result;try{result=await Settings.findOneAndUpdate({_id:'hubs',revision},{$set:{welcomeCovers},$inc:{revision:1}},{new:true,upsert:revision===0,setDefaultsOnInsert:true});}catch(e){if(e.code!==11000)throw e;}
 if(!result)fail('Settings changed elsewhere. Refresh before saving your welcome covers.',409);
 res.json({settings:result});
}
export async function uploadWelcomeCover(req,res){
 let proof;try{proof=decodeProof(req.body.image);}catch(e){fail(e.message.replace(/Receipt image/g,'Cover image').replace(/Receipt contents/g,'Image contents'));}
 const {CLOUDINARY_CLOUD_NAME:cloud_name,CLOUDINARY_API_KEY:api_key,CLOUDINARY_API_SECRET:api_secret}=process.env;
 if(!cloud_name||!api_key||!api_secret)fail('Configure your existing Cloudinary account before uploading welcome covers. Bundled default covers still work.',503);
 let result;try{result=await (cloudinary.v2||cloudinary).uploader.upload(`data:${proof.mime};base64,${proof.data.toString('base64')}`,{cloud_name,api_key,api_secret,folder:'tactical-trends/welcome-covers',resource_type:'image',allowed_formats:['jpg','jpeg','png','webp'],transformation:[{width:1200,height:1200,crop:'limit'},{quality:'auto',fetch_format:'webp'}]});}catch{fail('The cover could not be uploaded. Your published cover is unchanged. Try another image or check image storage.',502);}
 if(!result?.secure_url?.startsWith('https://'))fail('Image storage did not return a secure cover URL.',502);
 res.json({url:result.secure_url});
}
