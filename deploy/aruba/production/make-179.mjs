import {readFileSync,writeFileSync} from 'node:fs';
let s=readFileSync('deploy/aruba/production/release-map-upload-176.sh','utf8');
s=s.replaceAll('map-upload-176','map-dialog-179').replaceAll('MAP_UPLOAD_176','MAP_DIALOG_179');
s=s.replace('OLD_INDEX=f8eadf0925bee8c7767171d153a136a5ab37ea79ff399794efa701ea34850895\nNEW_INDEX=0b098a4841458de72ad52fe283106458f00a231f529bd7a48a64c2832a75d9eb',
 'OLD_INDEX=6ab9d7d38e24b9d5314ae91ef05dd218c7ed65dc84f610c4b3a38d580424dd72\nNEW_INDEX=d7731648a0848b5ceb8d7aa461aca54a526cbcece1b885680277d80df3fc1193');
s=s.replace('# Frontend-only production fix: accept migrated chapter timestamps in the\n# chapter-map upload acknowledgement. No API, SQL or container restart.',
 '# Frontend-only production update: styled in-app map upload dialog with drag\n# and drop, plus the 178 map preview/remove/save fixes. No API or SQL restart.');
for(const token of ['map-upload-176','MAP_UPLOAD_176'])if(s.includes(token))throw Error('release 179 contains '+token);
writeFileSync('deploy/aruba/production/release-map-dialog-179.sh',s);

let p=readFileSync('deploy/aruba/production/package-map-upload-176.mjs','utf8');
p=p.replaceAll('map-upload-176','map-dialog-179').replaceAll('MAP_UPLOAD_176','MAP_DIALOG_179');
p=p.replace("if(sha(index)!=='0b098a4841458de72ad52fe283106458f00a231f529bd7a48a64c2832a75d9eb')",
 "if(sha(index)!=='d7731648a0848b5ceb8d7aa461aca54a526cbcece1b885680277d80df3fc1193')");
p=p.replace("if(!index.toString().includes('/vtt/assets/index-S1UP85HS.js')||\n   !index.toString().includes('/vtt/assets/index-BN7BN5OV.css'))",
 "if(!index.toString().includes('/vtt/assets/index-DiPVaj_-.js')||\n   !index.toString().includes('/vtt/assets/index-Bn03nO3z.css'))");
p=p.replace(/const assets=\{\n 'index-S1UP85HS\.js':'d95205ca8e0595203eeb475619a0d37639836884fe9aa7cac987e3e8aca55ee0',\n 'dice3dRenderer-DuBDg-9K\.js':'[0-9a-f]+',\n\};/,
 "const assets={\n 'index-DiPVaj_-.js':'757ce86b414ab007a57afd6ff92a78d91c807033fcaf949558e19d9e8fda49d9',\n 'index-Bn03nO3z.css':'39537dd4f8c6e02706b480541b29c61f8df2bcb790862bd5ffef6dd587aa82f0',\n 'dice3dRenderer-BuRTrqlJ.js':'70285ddb3275986fbe0b1dbd0191a6ddc842c6404e5422f5d9faf7e828065fdd',\n};");
p=p.replace("if(sha(readFileSync(resolve(build,'assets','index-S1UP85HS.js')))!=='d95205ca8e0595203eeb475619a0d37639836884fe9aa7cac987e3e8aca55ee0')\n throw Error('Unexpected JS hash');",
 "if(sha(readFileSync(resolve(build,'assets','index-DiPVaj_-.js')))!=='757ce86b414ab007a57afd6ff92a78d91c807033fcaf949558e19d9e8fda49d9')\n throw Error('Unexpected JS hash');");
for(const token of ['map-upload-176','MAP_UPLOAD_176','S1UP85HS','BN7BN5OV','DuBDg-9K'])if(p.includes(token))throw Error('package 179 contains '+token);
writeFileSync('deploy/aruba/production/package-map-dialog-179.mjs',p);
console.log('generated 179');
