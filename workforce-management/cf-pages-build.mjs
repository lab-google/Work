// Build one static artifact for GitHub Pages and Cloudflare Pages.
// No Workers, credentials, or other products' folders are involved.
import {copyFile, mkdir, rm, readFile, writeFile} from "node:fs/promises";
import path from "node:path";

const root=process.cwd();
if(path.basename(root)!=="workforce-management")throw Error("Run from workforce-management/");
const out=path.join(root,"dist");
await rm(out,{recursive:true,force:true});
for(const sub of ['admin','mini','employee'])await mkdir(path.join(out,sub),{recursive:true});
const common=["app.js","swap-sync.js","prd-modules.mjs","prd-ui.mjs","style.css","brand.svg","address-lookup.mjs","address-engine.mjs"];
for(const file of ["index.html","style.css","brand.svg","work-demo.jpg","work-demo.mp4"])await copyFile(path.join(root,file),path.join(out,file));
for(const file of common)await copyFile(path.join(root,file),path.join(out,"admin",file));
await copyFile(path.join(root,"admin","index.html"),path.join(out,"admin","index.html"));
for(const file of common)await copyFile(path.join(root,file),path.join(out,"mini",file));
await copyFile(path.join(root,"mini","index.html"),path.join(out,"mini","index.html"));
await copyFile(path.join(root,"mini","mini.css"),path.join(out,"mini","mini.css"));
for(const file of common)await copyFile(path.join(root,file),path.join(out,"employee",file));
await copyFile(path.join(root,"employee","index.html"),path.join(out,"employee","index.html"));
await copyFile(path.join(root,"mini","mini.css"),path.join(out,"employee","mini.css"));
const page=await readFile(path.join(out,"index.html"),"utf8");
if(page.includes("id=\"appContent\"")||!page.includes("./style.css"))throw Error("Public site must be independent");
const adminPage=await readFile(path.join(out,"admin","index.html"),"utf8");
if(!adminPage.includes("./app.js")||!adminPage.includes("id=\"appContent\""))throw Error("Admin assets missing");
const miniPage=await readFile(path.join(out,"mini","index.html"),"utf8");
if(!miniPage.includes("./mini.css"))throw Error("Work MINI assets missing");
await writeFile(path.join(out,"_headers"),"/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n","utf8");
console.log("Built public site, /admin/ and /mini/ independently");

// Both deployments share one artifact. Only the public custom domain is canonical.
const site = 'https://work.monsterport.com/';
if (!page.includes('rel="canonical" href="'+site+'"') || page.includes('noindex')) throw Error('Check homepage SEO');
const logo = (await readFile(path.join(root,'brand.svg'),'utf8')).match(/data:image\/png;base64,([\w+/=]+)/);
if (!logo) throw Error('Missing embedded brand PNG');
await writeFile(path.join(out,'brand.png'),Buffer.from(logo[1],'base64'));
await writeFile(path.join(out,'robots.txt'),'User-agent: *\nAllow: /\nSitemap: '+site+'sitemap.xml\n');
await writeFile(path.join(out,'sitemap.xml'),'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>'+site+'</loc></url></urlset>\n');
