import { build } from "esbuild";
import { mkdir, writeFile, copyFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { READER_SAMPLES, READER_DIAGRAM, READER_MARKDOWN } from "../examples/reader-samples.mjs";
import { installShortStacks } from "./short-stack.mjs";

// 21 Nov 2026: this script imports its bundles through data: URLs (below), and an error thrown inside one carried
// the whole 13 MB address in every stack frame: one failing run printed 39 MB into the test log. An error that ends
// the script is now printed as its message and the frames outside the bundle; the script still exits 1.
installShortStacks("build-reader-assets");

const origin = "https://agent-data-tools.revmesh2074.workers.dev";
// The product host (PUBLIC_SITE_ORIGIN in wrangler.jsonc): the human example pages name their own address there as
// canonical, as the Worker's pages do after lib/public-site.ts. Falls back to the origin above when it is not set.
const siteOrigin = (/"PUBLIC_SITE_ORIGIN"\s*:\s*"(https:\/\/[a-z0-9.-]+)\/?"/i.exec(
  await readFile(new URL("../wrangler.jsonc", import.meta.url), "utf8"),
)?.[1] ?? origin);
const { version } = JSON.parse(
  await readFile(new URL("../package.json", import.meta.url), "utf8"),
);
const clientDir = new URL(
  `../public/clients/reader/${version}/`,
  import.meta.url,
);
const samplesDir = new URL("../public/examples/extract/", import.meta.url);
await mkdir(clientDir, { recursive: true });
await mkdir(new URL("sources/", samplesDir), { recursive: true });
const bundle = await build({
  entryPoints: ["clients/reader-client.mjs"],
  bundle: true,
  write: false,
  platform: "node",
  format: "esm",
  target: "node20.19",
  banner: {
    js: '#!/usr/bin/env node\nimport { createRequire as readerCreateRequire } from "node:module"; const require = readerCreateRequire(import.meta.url);',
  },
});
const browserBundle = await build({ entryPoints: ["clients/reader-command-builder.ts"], bundle: true, write: false, platform: "browser", format: "esm", target: "es2022" });
const browser = browserBundle.outputFiles[0].text;
await writeFile(new URL("command-builder.js", clientDir), browser);
const client = bundle.outputFiles[0].text;
const mcpBundle = await build({
  entryPoints: ["clients/reader-mcp.mjs"], bundle: true, write: false,
  platform: "node", format: "esm", target: "node20.19",
  banner: { js: '#!/usr/bin/env node\nimport { createRequire as mcpCreateRequire } from "node:module"; const require = mcpCreateRequire(import.meta.url);' }
});
const mcpClient = mcpBundle.outputFiles[0].text;
const hash = (s) => createHash("sha256").update(s).digest("hex");
await writeFile(new URL("reader-client.mjs", clientDir), client);
await writeFile(new URL("reader-mcp.mjs", clientDir), mcpClient);
// Buyers need verify only the executable they downloaded, without unrelated files.
await writeFile(new URL("reader-client.mjs.sha256", clientDir), hash(client) + "  reader-client.mjs\n");
await writeFile(new URL("reader-mcp.mjs.sha256", clientDir), hash(mcpClient) + "  reader-mcp.mjs\n");
await writeFile(
  new URL("SHA256SUMS", clientDir),
  hash(client) + "  reader-client.mjs\n" + hash(browser) + "  command-builder.js\n" + hash(mcpClient) + "  reader-mcp.mjs\n",
);
// Preserve the exact previously published version, independently of new bundles.
const archive = new URL("../clients/releases/1.1.1/", import.meta.url);
const oldClient = await readFile(new URL("reader-client.mjs", archive));
if (hash(oldClient) !== "706472f78bc384af2a13e348d82a195c55d161a93816aa10c477c205e357a395") throw Error("Immutable 1.1.1 client changed");
const oldDir = new URL("../public/clients/reader/1.1.1/", import.meta.url);
await mkdir(oldDir, { recursive: true });
for (const file of ["reader-client.mjs", "SHA256SUMS"]) await copyFile(new URL(file, archive), new URL(file, oldDir));
// Retain the second published version as well, including its browser command builder.
const archive112 = new URL("../clients/releases/1.1.2/", import.meta.url);
const old112 = new URL("../public/clients/reader/1.1.2/", import.meta.url);
await mkdir(old112, { recursive: true });
const pinned112 = { "reader-client.mjs": "706472f78bc384af2a13e348d82a195c55d161a93816aa10c477c205e357a395", "command-builder.js": "5b66356133ae5c307680eae0bcf690e96e14db073ea6005a311723a3e1735cd0" };
for (const line of (await readFile(new URL("SHA256SUMS", archive112), "utf8")).trim().split("\n")) {
  const [expected, file] = line.trim().split(/\s+/);
  if (!["reader-client.mjs", "command-builder.js"].includes(file)) throw Error("Unexpected archived file");
  const bytes = await readFile(new URL(file, archive112));
  if (pinned112[file] !== expected || hash(bytes) !== expected) throw Error("Immutable 1.1.2 artifact changed");
  await copyFile(new URL(file, archive112), new URL(file, old112));
}
await copyFile(new URL("SHA256SUMS", archive112), new URL("SHA256SUMS", old112));
// Match the deployed 1.2.0 downloads exactly; new builds never replace old URLs.
const archive120 = new URL("../clients/releases/1.2.0/", import.meta.url);
const old120 = new URL("../public/clients/reader/1.2.0/", import.meta.url);
await mkdir(old120, { recursive: true });
const pinned120 = { "reader-client.mjs": "1ef97c9314184c2d96046b55b22eabdd87168ee58a11f5c7f4be3ddaa9ce7d4f", "command-builder.js": "5b66356133ae5c307680eae0bcf690e96e14db073ea6005a311723a3e1735cd0" };
for (const [file, expected] of Object.entries(pinned120)) {
  const bytes = await readFile(new URL(file, archive120));
  if (hash(bytes) !== expected) throw Error("Immutable 1.2.0 artifact changed");
  await copyFile(new URL(file, archive120), new URL(file, old120));
}
if (hash(await readFile(new URL("SHA256SUMS", archive120))) !== "808a059bb962e37f3fd17dd80dbda5cd6494ea75285800640ea80fc71b0445a9") throw Error("Immutable 1.2.0 checksum changed");
await copyFile(new URL("SHA256SUMS", archive120), new URL("SHA256SUMS", old120));
const archive121 = new URL("../clients/releases/1.2.1/", import.meta.url);
const old121 = new URL("../public/clients/reader/1.2.1/", import.meta.url);
await mkdir(old121, { recursive: true });
const pinned121 = { "reader-client.mjs": "1ef97c9314184c2d96046b55b22eabdd87168ee58a11f5c7f4be3ddaa9ce7d4f", "command-builder.js": "5b66356133ae5c307680eae0bcf690e96e14db073ea6005a311723a3e1735cd0", "reader-mcp.mjs": "fd2f7cbbd69d489d3709a2a3cfe6072f79da3f3682bcb067baa9a613e0fa3557", "SHA256SUMS": "e4942306f221e149e0556bc714a812ece4bcf95c15eb67061799de4db37d6342" };
for(const [file,expected] of Object.entries(pinned121)) {
  const bytes=await readFile(new URL(file,archive121));
  if(hash(bytes)!==expected) throw Error("Immutable 1.2.1 artifact changed");
  await copyFile(new URL(file,archive121),new URL(file,old121));
}
const pinned130 = {"command-builder.js": "5909385fb9455fb2ed16b9ee4580a534e7541ec668a3e650c8131ae08f53a446", "reader-client.mjs": "4ab8363a3380c3debb56ae552fc4f328281b209992b25d38d02df6b59e9da400", "reader-client.mjs.sha256": "1322406c3b4378363da245fdce48b4f5a10134dede69d0087d235446592392e9", "reader-mcp.mjs": "07eea006e23b894a23c0bd78f3244c8fff3cfbb7c5411b938464e14d55f5f90d", "reader-mcp.mjs.sha256": "ca3d5787667c2ee4bac205453a4c3999447693f8a260d32c7ee02189ef39386d", "SHA256SUMS": "545576432640401ff533f88bf3b7f8c8a5c4277b5a638a24afc40b252facd85d"};
for(const [file,expected] of Object.entries(pinned130)) {
  const from=new URL("../clients/releases/1.3.0/"+file,import.meta.url),to=new URL("../public/clients/reader/1.3.0/"+file,import.meta.url);
  const bytes=await readFile(from);if(hash(bytes)!==expected)throw Error("Immutable 1.3.0 artifact changed");
  await mkdir(new URL("../public/clients/reader/1.3.0/",import.meta.url),{recursive:true});await copyFile(from,to);
}
const pinned131 = {"command-builder.js": "5909385fb9455fb2ed16b9ee4580a534e7541ec668a3e650c8131ae08f53a446", "reader-client.mjs": "4ab8363a3380c3debb56ae552fc4f328281b209992b25d38d02df6b59e9da400", "reader-client.mjs.sha256": "1322406c3b4378363da245fdce48b4f5a10134dede69d0087d235446592392e9", "reader-mcp.mjs": "61c39b0f078c3b231ac099c278fd2cc70415cf8d217539835f2209bfa43845c8", "reader-mcp.mjs.sha256": "a139571d01485b7e78150ede925c1b986c99a12477783d606278b9611e4e579d", "SHA256SUMS": "9eae859d77e3e1ebe24998cd03d8cda3474b3a6482a53d6f41cd06056fc16920"};
for(const [file,expected] of Object.entries(pinned131)) {
  const from=new URL("../clients/releases/1.3.1/"+file,import.meta.url),to=new URL("../public/clients/reader/1.3.1/"+file,import.meta.url);
  const bytes=await readFile(from);if(hash(bytes)!==expected)throw Error("Immutable 1.3.1 artifact changed");
  await mkdir(new URL("../public/clients/reader/1.3.1/",import.meta.url),{recursive:true});await copyFile(from,to);
}
const pinned140 = {"reader-client.mjs": "4ff22236dd5114163b36b1680c6b0035249b159ae1256140905162f7d9aeee4d", "reader-mcp.mjs": "96fb0ba2a559c2a3f86d2f0e8e236e3554b0704b4a2bc47462c2acc5fcb7807f", "command-builder.js": "5909385fb9455fb2ed16b9ee4580a534e7541ec668a3e650c8131ae08f53a446", "SHA256SUMS": "6b4ec8eb4ffd7bb81e4141125020be7fe9005ca214dcd2da457a30105ccaf99f", "reader-client.mjs.sha256": "62c238cf4e6bb6c883ceb5b968b2fe9b3eaed5a0e4a0208fd70627ba97b883c3", "reader-mcp.mjs.sha256": "8282ee859ad0cd80eead388a2668a833bc94b3ebe5aa2a4ec0dee8956d8ec0eb"};
for(const [file,expected] of Object.entries(pinned140)) {
 const from=new URL("../clients/releases/1.4.0/"+file,import.meta.url),to=new URL("../public/clients/reader/1.4.0/"+file,import.meta.url);
 const bytes=await readFile(from);if(hash(bytes)!==expected)throw Error("Immutable 1.4.0 artifact changed");
 await mkdir(new URL("../public/clients/reader/1.4.0/",import.meta.url),{recursive:true});await copyFile(from,to);
}
const pinned141 = {"reader-client.mjs": "4ff22236dd5114163b36b1680c6b0035249b159ae1256140905162f7d9aeee4d", "reader-mcp.mjs": "6d1ebf35657fcd19162030b226b9aa6293cfdc4bfec9b08927d5d4c403ae9efe", "command-builder.js": "5909385fb9455fb2ed16b9ee4580a534e7541ec668a3e650c8131ae08f53a446", "SHA256SUMS": "cf8b8a1d730eb070e6eadb50b442431a4767d86694c82d5678149ee8e686b728", "reader-client.mjs.sha256": "62c238cf4e6bb6c883ceb5b968b2fe9b3eaed5a0e4a0208fd70627ba97b883c3", "reader-mcp.mjs.sha256": "4c8de6bff8ebdfd553f59170a57745ab3bb3a89e234566509806efb74287a741"};
for(const [file,expected] of Object.entries(pinned141)) {
 const from=new URL("../clients/releases/1.4.1/"+file,import.meta.url),to=new URL("../public/clients/reader/1.4.1/"+file,import.meta.url);
 const bytes=await readFile(from);if(hash(bytes)!==expected)throw Error("Immutable 1.4.1 artifact changed");
 await mkdir(new URL("../public/clients/reader/1.4.1/",import.meta.url),{recursive:true});await copyFile(from,to);
}
const pinned150 = {"reader-client.mjs": "4ff22236dd5114163b36b1680c6b0035249b159ae1256140905162f7d9aeee4d", "reader-mcp.mjs": "527fca8dde91d3a44cf8c048d3cecfb3b1f632c78d5501dafa50ba2f65da7fb8", "command-builder.js": "5909385fb9455fb2ed16b9ee4580a534e7541ec668a3e650c8131ae08f53a446", "SHA256SUMS": "d5f973c20da683f0b07defb722ce4e56ba6a5790d78903332c4e418d71d4aa1a", "reader-client.mjs.sha256": "62c238cf4e6bb6c883ceb5b968b2fe9b3eaed5a0e4a0208fd70627ba97b883c3", "reader-mcp.mjs.sha256": "8c4274eaf42dd00173e9bd7bcbe6a1fd91701c03fd2bd3d75510da7993194e58"};
for(const [file,expected] of Object.entries(pinned150)) {
 const from=new URL("../clients/releases/1.5.0/"+file,import.meta.url),to=new URL("../public/clients/reader/1.5.0/"+file,import.meta.url);
 const bytes=await readFile(from);if(hash(bytes)!==expected)throw Error("Immutable 1.5.0 artifact changed");
 await mkdir(new URL("../public/clients/reader/1.5.0/",import.meta.url),{recursive:true});await copyFile(from,to);
}
const pinned151 = {"reader-client.mjs": "4ff22236dd5114163b36b1680c6b0035249b159ae1256140905162f7d9aeee4d", "reader-mcp.mjs": "736d66e7f07a34e7fb3e4f73856f77ffac92982b3097b7356785f87c9e28b4c4", "command-builder.js": "5909385fb9455fb2ed16b9ee4580a534e7541ec668a3e650c8131ae08f53a446", "SHA256SUMS": "2150700f0cbffaea195df00e6b6e319b6a9146d68bda181c93100cb107435374", "reader-client.mjs.sha256": "62c238cf4e6bb6c883ceb5b968b2fe9b3eaed5a0e4a0208fd70627ba97b883c3", "reader-mcp.mjs.sha256": "9cf282ce2d15a99259817ce2c39035485910aea589d5c1fd5a25923f04345fc4"};
for(const [file,expected] of Object.entries(pinned151)) {
 const from=new URL("../clients/releases/1.5.1/"+file,import.meta.url),to=new URL("../public/clients/reader/1.5.1/"+file,import.meta.url);
 const bytes=await readFile(from);if(hash(bytes)!==expected)throw Error("Immutable 1.5.1 artifact changed");
 await mkdir(new URL("../public/clients/reader/1.5.1/",import.meta.url),{recursive:true});await copyFile(from,to);
}
const pinned160 = {"reader-client.mjs": "4ff22236dd5114163b36b1680c6b0035249b159ae1256140905162f7d9aeee4d", "reader-mcp.mjs": "9eac04b78bb8aa6bb6cabc8d9d5c77bc74ffbdcfa18b57359d95c500f8b840ac", "command-builder.js": "5909385fb9455fb2ed16b9ee4580a534e7541ec668a3e650c8131ae08f53a446", "SHA256SUMS": "6a92154568aff4f0f82fe095bcafee3cd9a5d887983cb8b24a14163336d83a58", "reader-client.mjs.sha256": "62c238cf4e6bb6c883ceb5b968b2fe9b3eaed5a0e4a0208fd70627ba97b883c3", "reader-mcp.mjs.sha256": "e14c0ec6de1498f2389a29edd050fb4e306d8d6a9482e40e54fd3065814ca432"};
for(const [file,expected] of Object.entries(pinned160)) {
 const from=new URL("../clients/releases/1.6.0/"+file,import.meta.url),to=new URL("../public/clients/reader/1.6.0/"+file,import.meta.url);
 const bytes=await readFile(from);if(hash(bytes)!==expected)throw Error("Immutable 1.6.0 artifact changed");
 await mkdir(new URL("../public/clients/reader/1.6.0/",import.meta.url),{recursive:true});await copyFile(from,to);
}
const pinned170 = {"reader-client.mjs": "4ff22236dd5114163b36b1680c6b0035249b159ae1256140905162f7d9aeee4d", "reader-mcp.mjs": "1ed7af5a08a9451846c0176745556ca2cce183bcfb61a4e0ef1f197f78c403f8", "command-builder.js": "5909385fb9455fb2ed16b9ee4580a534e7541ec668a3e650c8131ae08f53a446", "SHA256SUMS": "69bc9ede56f7005aee471dd512df2f045c331a57c10563938fd7242dff7d9435", "reader-client.mjs.sha256": "62c238cf4e6bb6c883ceb5b968b2fe9b3eaed5a0e4a0208fd70627ba97b883c3", "reader-mcp.mjs.sha256": "713624579a7f3e47de172286cf1f8e424091c099024b3754a0144fb5e0e00365"};
for(const [file,expected] of Object.entries(pinned170)) {
 const from=new URL("../clients/releases/1.7.0/"+file,import.meta.url),to=new URL("../public/clients/reader/1.7.0/"+file,import.meta.url);
 const bytes=await readFile(from);if(hash(bytes)!==expected)throw Error("Immutable 1.7.0 artifact changed");
 await mkdir(new URL("../public/clients/reader/1.7.0/",import.meta.url),{recursive:true});await copyFile(from,to);
}
const pinned171 = {"reader-client.mjs": "4ff22236dd5114163b36b1680c6b0035249b159ae1256140905162f7d9aeee4d", "reader-mcp.mjs": "9611e94e0e39d32293b8034472d40246926378a6787259ae6df123fc667974ae", "command-builder.js": "5909385fb9455fb2ed16b9ee4580a534e7541ec668a3e650c8131ae08f53a446", "SHA256SUMS": "706d123ed9a323c17f456f711ba71c824da374d303da8c0072400f516f35c3d1", "reader-client.mjs.sha256": "62c238cf4e6bb6c883ceb5b968b2fe9b3eaed5a0e4a0208fd70627ba97b883c3", "reader-mcp.mjs.sha256": "09ec637b8ca4d38a46ac791765dfbb74aad906cca0cf8682300b4b7bae2cbb53"};
for(const [file,expected] of Object.entries(pinned171)) {
 const from=new URL("../clients/releases/1.7.1/"+file,import.meta.url),to=new URL("../public/clients/reader/1.7.1/"+file,import.meta.url);
 const bytes=await readFile(from);if(hash(bytes)!==expected)throw Error("Immutable 1.7.1 artifact changed");
 await mkdir(new URL("../public/clients/reader/1.7.1/",import.meta.url),{recursive:true});await copyFile(from,to);
}
const pinned172 = {"reader-client.mjs": "4ff22236dd5114163b36b1680c6b0035249b159ae1256140905162f7d9aeee4d", "reader-mcp.mjs": "eab338d7d315ffc8a2b73f9d8bc36aaab4f290129234633abc2bbb1ae30bdc7a", "command-builder.js": "5909385fb9455fb2ed16b9ee4580a534e7541ec668a3e650c8131ae08f53a446", "SHA256SUMS": "1f55ead024fa01e9378166dd36649c51360753d01fd92fa7bfd0d055d345938a", "reader-client.mjs.sha256": "62c238cf4e6bb6c883ceb5b968b2fe9b3eaed5a0e4a0208fd70627ba97b883c3", "reader-mcp.mjs.sha256": "096ea07e51a75a06cab679eb83faddc2cf5be1542e9e981657e060eeb929767d"};
for(const [file,expected] of Object.entries(pinned172)) {
 const from=new URL("../clients/releases/1.7.2/"+file,import.meta.url),to=new URL("../public/clients/reader/1.7.2/"+file,import.meta.url);
 const bytes=await readFile(from);if(hash(bytes)!==expected)throw Error("Immutable 1.7.2 artifact changed");
 await mkdir(new URL("../public/clients/reader/1.7.2/",import.meta.url),{recursive:true});await copyFile(from,to);
}
const pinned173 = {"reader-client.mjs":"2b7bd55dad89fcfb3072e0bf0c8194c4c8bc37c0902c9da17f1b3ed90317064d","reader-mcp.mjs":"3337df5abfef2eaa899ea6f45d8f78ccd07f73a903328f77ab403f4ac7d5f20e","command-builder.js":"5909385fb9455fb2ed16b9ee4580a534e7541ec668a3e650c8131ae08f53a446","SHA256SUMS":"660fdd80afd8b2b39429579e545d629ecd8e2e72249cf8cbd43b43bc31ddea4a","reader-client.mjs.sha256":"b291f405edec017f9f59b5ad4f8f6b3945f7ec2d46e53715496077f83d84ccdd","reader-mcp.mjs.sha256":"7cc0e525b27710368d85173dec69a55c4b821efdae220ffddafff720875c698a"};
for(const [file,expected] of Object.entries(pinned173)) {
 const from=new URL("../clients/releases/1.7.3/"+file,import.meta.url),to=new URL("../public/clients/reader/1.7.3/"+file,import.meta.url);
 const bytes=await readFile(from);if(hash(bytes)!==expected)throw Error("Immutable 1.7.3 artifact changed");
 await mkdir(new URL("../public/clients/reader/1.7.3/",import.meta.url),{recursive:true});await copyFile(from,to);
}
const pinned174 = {"reader-client.mjs": "2b7bd55dad89fcfb3072e0bf0c8194c4c8bc37c0902c9da17f1b3ed90317064d", "reader-mcp.mjs": "4cb7fad7024a009fb2de2cb15342a2a1cd9169e8062cdd27a0481aaa170b97a7", "command-builder.js": "5909385fb9455fb2ed16b9ee4580a534e7541ec668a3e650c8131ae08f53a446", "SHA256SUMS": "ac688cfaf07ce42a6f5a022bcf525bccfc39a4fc6c99551001f53516acbfac68", "reader-client.mjs.sha256": "b291f405edec017f9f59b5ad4f8f6b3945f7ec2d46e53715496077f83d84ccdd", "reader-mcp.mjs.sha256": "0e10e82a96b0784a056655efb3c48b53acf7657cbfefea4f9941184f7113b5a5"};
for(const [file,expected] of Object.entries(pinned174)) {
 const from=new URL("../clients/releases/1.7.4/"+file,import.meta.url),to=new URL("../public/clients/reader/1.7.4/"+file,import.meta.url);
 const bytes=await readFile(from);if(hash(bytes)!==expected)throw Error("Immutable 1.7.4 artifact changed");
 await mkdir(new URL("../public/clients/reader/1.7.4/",import.meta.url),{recursive:true});await copyFile(from,to);
}
const pinned175 = {"reader-client.mjs": "2b7bd55dad89fcfb3072e0bf0c8194c4c8bc37c0902c9da17f1b3ed90317064d", "reader-mcp.mjs": "4dcac44337d703c3966f8e19cfb652b3af8c45c04a6c8a9ad0d29f4646e3276e", "command-builder.js": "5909385fb9455fb2ed16b9ee4580a534e7541ec668a3e650c8131ae08f53a446", "SHA256SUMS": "722b062521d0f030207b7d34d5b374df08c5a2ce955d5b0f7e7686f0b1d2d870", "reader-client.mjs.sha256": "b291f405edec017f9f59b5ad4f8f6b3945f7ec2d46e53715496077f83d84ccdd", "reader-mcp.mjs.sha256": "f4719ce1d03ff42dd9725e6bca054283516dc471b02a585a8c6d85ec5674ef88"};
for(const [file,expected] of Object.entries(pinned175)) {
 const from=new URL("../clients/releases/1.7.5/"+file,import.meta.url),to=new URL("../public/clients/reader/1.7.5/"+file,import.meta.url);
 const bytes=await readFile(from);if(hash(bytes)!==expected)throw Error("Immutable 1.7.5 artifact changed");
 await mkdir(new URL("../public/clients/reader/1.7.5/",import.meta.url),{recursive:true});await copyFile(from,to);
}
const pinned176 = {"reader-client.mjs":"2b7bd55dad89fcfb3072e0bf0c8194c4c8bc37c0902c9da17f1b3ed90317064d","reader-mcp.mjs":"38e4bcfbeab11362d31bc2c6044674780397c394866f9e51baeb474bfdfb6c23","command-builder.js":"5909385fb9455fb2ed16b9ee4580a534e7541ec668a3e650c8131ae08f53a446","SHA256SUMS":"963de4ad133f4884d8444501848be1784b40886f7bce5ff9514fbc57d489ec3f","reader-client.mjs.sha256":"b291f405edec017f9f59b5ad4f8f6b3945f7ec2d46e53715496077f83d84ccdd","reader-mcp.mjs.sha256":"7c8edc9df23f0bbc5caea6d08d610cbf32733845162c7283a4fd4cbdb9475620"};
for(const [file,expected] of Object.entries(pinned176)) {
 const from=new URL("../clients/releases/1.7.6/"+file,import.meta.url),to=new URL("../public/clients/reader/1.7.6/"+file,import.meta.url);
 const bytes=await readFile(from);if(hash(bytes)!==expected)throw Error("Immutable 1.7.6 artifact changed");
 // The public dir is gitignored, so on a clean checkout only the current version's clientDir exists. Earlier releases
 // must create their own dir before copying (19 Nov 2026 CI: copyFile ENOENT once the current version moved to 1.7.7).
 await mkdir(new URL("../public/clients/reader/1.7.6/",import.meta.url),{recursive:true});await copyFile(from,to);
}
// 1.7.7 corrects the pinned payTo in the standalone reader (the 1.7.6 constant was the retired wallet, so every
// quote/buy was refused with payment_terms_rejected). 1.7.6 stays immutable above; this pins the new download.
const pinned177 = {"reader-client.mjs":"2a88197c111b633bef0af3171bb91bbf13566c89219ac10bad179e4f55fda140","reader-mcp.mjs":"c7225c2ab3a138efcd5140d99d6b66ac4117720547357a1c69ba26646980c15b","command-builder.js":"a039cc07f2c52920685614be4e5d0051c357b7fef7e686e60352987e66ebdc91","SHA256SUMS":"464d911589759dd827d5b273475960ab36777dd0ad2fdb3b220e125f2b1decdf","reader-client.mjs.sha256":"9bc389165e33a3c2a62e0d892b175a149778bab7cb7f2e1ced7e652308a89e36","reader-mcp.mjs.sha256":"cb13ca861d5f01753883dd5930c68efd2c12825717d158a860f3889b6e739058"};
for(const [file,expected] of Object.entries(pinned177)) {
  const from=new URL("../clients/releases/1.7.7/"+file,import.meta.url),to=new URL("../public/clients/reader/1.7.7/"+file,import.meta.url);
  const bytes=await readFile(from);if(hash(bytes)!==expected)throw Error("Immutable 1.7.7 artifact changed");
  await copyFile(from,to);
}
const compiled = await build({
  stdin: {contents: 'export {extract} from "./src/routes/extract"; export {ENDPOINTS} from "./src/endpoints";', resolveDir: process.cwd(), sourcefile: "reader-samples-build.ts"},
  bundle: true,
  write: false,
  format: "esm",
  platform: "node",
});
const { extract, ENDPOINTS } = await import(
  "data:text/javascript;base64," +
    Buffer.from(compiled.outputFiles[0].text).toString("base64")
);
await writeFile(new URL("sources/job-flow.svg",samplesDir),READER_DIAGRAM);
const actualFetch = globalThis.fetch;
const sources = new Map(
  READER_SAMPLES.map((s) => [
    origin + `/examples/extract/sources/${s.id}.html`,
    s.html,
  ]),
);
const generatedAt = new Date().toISOString(),
  samples = [];
const markdownSourceUrl = origin + "/examples/extract/sources/markdown-guide.md";
sources.set(markdownSourceUrl, READER_MARKDOWN);
let sectionDemo, markdownDemo;
try {
  globalThis.fetch = async (input) => {
    const url = String(input);
    if (!sources.has(url))
      throw Error("Sample build attempted an external request");
    return new Response(sources.get(url), {
      headers: { "content-type": url === markdownSourceUrl ? "text/markdown;charset=utf-8" : "text/html;charset=utf-8" },
    });
  };
  for (const sample of READER_SAMPLES) {
    const sourceUrl = origin + `/examples/extract/sources/${sample.id}.html`;
    const result = await extract(sourceUrl, String(sample.maxChars), "both");
    const body =
      JSON.stringify(
        {
          demonstration: true,
          method:
            "Build-time actual extractor on owned source; no production payment or receipt",
          generatedAt,
          toolVersion: version,
          result,
        },
        null,
        2,
      ) + "\n";
    await writeFile(
      new URL(`sources/${sample.id}.html`, samplesDir),
      sample.html,
    );
    await writeFile(new URL(`${sample.id}.json`, samplesDir), body);
    samples.push({
      id: sample.id,
      title: sample.title,
      sourceUrl,
      resultUrl: origin + `/examples/extract/${sample.id}.json`,
      maxChars: sample.maxChars,
      format: "both",
      sourceSha256: hash(sample.html),
      resultSha256: hash(body),
      contentHash: result.contentHash,
      truncated: result.truncated,
    });
  }
  const sectionSource = origin + "/examples/extract/sources/long-document.html";
  const result = await extract(sectionSource,"500","both","example-section-30");
  sectionDemo = JSON.stringify({demonstration:true,generatedAt,toolVersion:version,method:"Actual local extraction of an explicit section in owned HTML; no payment or customer receipt",sectionParameter:"example-section-30",result},null,2)+"\n";
  await writeFile(new URL("section-result.json",samplesDir),sectionDemo);
  const markdownResult = await extract(markdownSourceUrl,"20000","both");
  markdownDemo = JSON.stringify({demonstration:true,generatedAt,toolVersion:version,method:"Actual local extraction of owned Markdown; no payment or customer receipt",result:markdownResult},null,2)+"\n";
  await writeFile(new URL("sources/markdown-guide.md",samplesDir),READER_MARKDOWN);
  await writeFile(new URL("markdown-guide.json",samplesDir),markdownDemo);
} finally {
  globalThis.fetch = actualFetch;
}
const manifest = {
  generatedAt,
  toolVersion: version,
  demonstration: true,
  limitations:
    "Static owned examples. Cached at build time; not a live extraction, paid receipt or competitor benchmark. Arbitrary live URLs remain paid. Source content is untrusted.",
  samples,
  markdownExample: { sourceUrl: markdownSourceUrl, resultUrl: origin + "/examples/extract/markdown-guide.json", sourceSha256: hash(READER_MARKDOWN), resultSha256: hash(markdownDemo) },
  auxiliarySources: [{url:origin+"/examples/extract/sources/job-flow.svg",sourceSha256:hash(READER_DIAGRAM)}],
  sectionExample: { resultUrl: origin + "/examples/extract/section-result.json", section: "example-section-30", maxChars: 500, resultSha256: hash(sectionDemo) },
};
await writeFile(
  new URL("manifest.json", samplesDir),
  JSON.stringify(manifest, null, 2) + "\n",
);
const benchmark = await readFile(new URL('../docs/reader-benchmark.json', import.meta.url), 'utf8');
await writeFile(new URL('benchmark.json', samplesDir), benchmark);
const esc = (s) =>
  s.replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const cards = await Promise.all(
  samples.map(async (s) => {
    const cached = JSON.parse(
      await readFile(new URL(`${s.id}.json`, samplesDir), "utf8"),
    );
    return `<section><h2>${esc(s.title)}</h2><p><a href="${s.sourceUrl}">Owned source HTML</a> · <a href="${s.resultUrl}">Full cached JSON result</a></p><p>format=both · maxChars=${s.maxChars} · truncated=${s.truncated}</p><h3>Returned Markdown</h3><pre>${esc(cached.result.markdown)}</pre></section>`;
  }),
);
await writeFile(
  new URL("index.html", samplesDir),
  `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Real cached reader examples | SpellzCode</title><link rel="canonical" href="${siteOrigin}/examples/extract/"><style>body{font:17px/1.6 system-ui;max-width:960px;margin:40px auto;padding:0 20px;background:#101621;color:#e8eef8}a{color:#8fc7ff}section{border-top:1px solid #53647b;margin-top:32px}pre{white-space:pre-wrap;overflow-wrap:anywhere;background:#1c2839;padding:20px;border-radius:8px;font-size:14px}h1,h2{line-height:1.25}</style><nav><a href="/#tools">All ${ENDPOINTS.length} tools and prices</a> · <a href="/guides/web-reading">Reader guide</a></nav><h1>Reader sample documents</h1><p>These documents demonstrate the /extract reader. The full service has ${ENDPOINTS.length} tools; <a href="/#tools">browse the complete catalog</a>.</p><p>Actual extractor ${version}, generated ${generatedAt}. These owned samples were processed locally during the build. They are cached demonstrations, not production purchases or payment receipts.</p><p>Arbitrary live URLs cost $0.002 per successful call. No JavaScript rendering, authenticated or paywalled access. <a href="/guides/web-reading">Buying guide and capped CLI</a> · <a href="/examples/extract/manifest.json">Manifest and hashes</a></p>${cards.join("")}<section><h2>Direct Markdown source</h2><p><a href="/examples/extract/sources/markdown-guide.md">Owned Markdown document</a> and <a href="/examples/extract/markdown-guide.json">actual cached JSON result</a>. Original syntax, whitespace and relative links are preserved within the output cap. Structured metadata is not parsed; no source instructions, code or links are executed.</p></section><section><h2>Read a late section within a small output limit</h2><p><a href="/examples/extract/section-result.json">Actual cached section example</a>: section=example-section-30, maxChars=500, same owned long-document source. Full-page output at this limit truncates before it; explicit selection returns that section only, not complete document coverage. Live selected reads remain $0.002.</p></section><p>Inspect source and output before choosing a tool. No universal extraction-quality claim is made.</p></html>`,
);
console.log(
  JSON.stringify({
    version,
    clientBytes: Buffer.byteLength(client),
    clientSha256: hash(client),
    cachedOwnedSamples: samples.length,
    noExternalRequests: true,
    noPayments: true,
  }),
);

// A real cached sitemap result from owned source; no arbitrary live extraction.
const { SITEMAP_SOURCE, SITEMAP_INDEX } = await import("../examples/sitemap-sample.mjs");
const sitemapBundle = await build({entryPoints:["src/routes/sitemap.ts"],bundle:true,write:false,platform:"node",format:"esm"});
const { sitemap } = await import("data:text/javascript;base64," + Buffer.from(sitemapBundle.outputFiles[0].text).toString("base64"));
const sitemapDir = new URL("../public/examples/sitemap/", import.meta.url);
await mkdir(sitemapDir, { recursive: true });
const previousFetch = globalThis.fetch;
let sitemapResult;
try {
  globalThis.fetch = async input => {
    if (String(input) !== origin + "/examples/sitemap/source.xml") throw Error("Unexpected sitemap example request");
    return new Response(SITEMAP_SOURCE,{headers:{"content-type":"application/xml"}});
  };
  sitemapResult = await sitemap(origin + "/examples/sitemap/source.xml", "", "2", "0");
} finally { globalThis.fetch = previousFetch; }
const sitemapOutput = JSON.stringify({demonstration:true,generatedAt,toolVersion:version,method:"Actual local sitemap tool on owned XML; no payment or customer receipt",result:sitemapResult},null,2)+"\n";
await writeFile(new URL("source.xml", sitemapDir), SITEMAP_SOURCE);
await writeFile(new URL("index.xml", sitemapDir), SITEMAP_INDEX);
await writeFile(new URL("result.json", sitemapDir), sitemapOutput);
await writeFile(new URL("manifest.json", sitemapDir), JSON.stringify({demonstration:true,generatedAt,toolVersion:version,sourceSha256:hash(SITEMAP_SOURCE),resultSha256:hash(sitemapOutput),limits:"512 KiB compressed/expanded XML, 1000 entries; no crawling or automatic child requests"},null,2)+"\n");
await writeFile(new URL("index.html", sitemapDir), `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Actual cached sitemap example | SpellzCode</title><style>body{font:17px/1.6 system-ui;max-width:900px;margin:40px auto;padding:0 20px}pre{overflow:auto;background:#8881;padding:20px}a{color:LinkText}</style><h1>Actual cached sitemap result</h1><p>Tool ${version}, generated ${generatedAt}. Owned XML processed locally during build; not a customer purchase or receipt. Live arbitrary sitemap requests cost $0.002 per successful call. A valid empty match is charged.</p><p><a href="/examples/sitemap/source.xml">Owned XML source</a> · <a href="/examples/sitemap/index.xml">Example sitemap index</a> · <a href="/examples/sitemap/result.json">Full result</a> · <a href="/examples/sitemap/manifest.json">Hashes</a></p><pre>${esc(JSON.stringify(sitemapResult,null,2))}</pre><p><a href="/guides/sitemap">Quote and capped purchase instructions</a></p></html>`);
