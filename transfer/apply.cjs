// Apply just the account switching changes to the running bind-mounted web project.
const fs = require("fs")
const path = require("path")
const [stage, project = "/app"] = process.argv.slice(2)
const source = path.join(project,"src")
const files = ["pages/companies/CompanyList.jsx", "components/AccountSwitcher.jsx", "api/client.js",
  "context/AuthContext.jsx", "context/CompanyContext.jsx", "components/AccountMenu.jsx"]
const read = p => fs.readFileSync(p, "utf8").replace(/\r\n/g,"\n")
if (JSON.parse(read(path.join(project,"package.json"))).name !== "vari-works-frontend")
  throw Error("Unexpected frontend. Nothing changed.")
const edits = []
for (const file of files) {
  const target = path.join(source,file)
  const incoming = path.join(stage,"src",file)
  const versions = ["before", "prior", "prior/direct"].map(v => path.join(stage,v,file))
  if (fs.existsSync(target) && read(target) === read(incoming)) continue
  if (!versions.some(v => fs.existsSync(v) === fs.existsSync(target) &&
      (!fs.existsSync(v) || read(v) === read(target))))
    throw Error("Local change in "+file+". Merge this file manually. No files were replaced.")
  edits.push({file,target,incoming})
}
const backup = path.join(project,".before-switch-"+Date.now())
for (const {file,target} of edits) {
  if (!fs.existsSync(target)) continue
  const copy=path.join(backup,file)
  fs.mkdirSync(path.dirname(copy),{recursive:true})
  fs.copyFileSync(target,copy)
}
const changed=[]
try {
  for (const entry of edits) {
    changed.push(entry)
    fs.copyFileSync(entry.incoming,entry.target)
  }
} catch(error) {
  for (const {file,target} of changed.reverse()) {
    const original=path.join(backup,file)
    if (fs.existsSync(original)) fs.copyFileSync(original,target)
    else fs.rmSync(target,{force:true})
  }
  throw error
}
console.log(edits.length ? "Installed switcher. Backup: "+backup : "Switcher already installed.")
