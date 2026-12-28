const {randomBytes,createCipheriv,createDecipheriv} = require('node:crypto');
const fs = require('node:fs');

function chave(criar=false) {
  if (criar && !fs.existsSync('.env.pim')) {
    fs.writeFileSync('.env.pim', 'PIM_KEY='+randomBytes(32).toString('hex')+
      '\nPIM_TOKEN='+randomBytes(32).toString('hex')+'\n',{flag:'wx',mode:0o600});
  }
  const config = require('dotenv').parse(fs.readFileSync('.env.pim'));
  if (!/^[a-f0-9]{64}$/.test(config.PIM_KEY || '')) throw Error('Chave inválida');
  return Buffer.from(config.PIM_KEY,'hex');
}

function proteger(key,valor,contexto) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm',key,iv);
  cipher.setAAD(Buffer.from(contexto));
  const data = Buffer.concat([cipher.update(valor,'utf8'),cipher.final()]);
  return Buffer.concat([iv,cipher.getAuthTag(),data]).toString('base64');
}

function abrir(key,valor,contexto) {
  const data = Buffer.from(valor,'base64');
  const cipher = createDecipheriv('aes-256-gcm',key,data.subarray(0,12));
  cipher.setAAD(Buffer.from(contexto));
  cipher.setAuthTag(data.subarray(12,28));
  return Buffer.concat([cipher.update(data.subarray(28)),cipher.final()]).toString('utf8');
}
module.exports={chave,proteger,abrir};
