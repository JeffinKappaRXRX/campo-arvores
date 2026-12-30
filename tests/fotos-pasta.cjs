const fs=require('fs'),a=require('assert'),s=fs.readFileSync(__dirname+'/../docs/tree-photos.js','utf8');
const f=new Function('URL',s.match(/function treePhotoFolder[^\n]+/)[0]+';return treePhotoFolder')(URL);
a.equal(f({photoReference:'https://drive.google.com/drive/folders/x'}).place,'Drive');
a.equal(f({photoReference:'https://energisa-my.sharepoint.com/personal/x'}).place,'OneDrive');
for(const u of ['', 'http://drive.google.com/x','https://energisa-my.sharepoint.com.mal.com/x','javascript:alert(1)',undefined])a.equal(f({photoReference:u}),null);
console.log('PASS fotos-pasta');
