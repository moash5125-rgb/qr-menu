const https = require('https');
const fs = require('fs');
const path = require('path');

const cssUrl = 'https://ethanol-nu.vercel.app/_next/static/immutable/chunks/34nrkakqpo5t6.css';
https.get(cssUrl, res => {
  let d = '';
  res.on('data', c => d += c);
  res.on('end', () => {
    fs.writeFileSync(path.join(__dirname, 'ethanol_style.css'), d);
    console.log('Saved ethanol_style.css, bytes:', d.length);
  });
});

