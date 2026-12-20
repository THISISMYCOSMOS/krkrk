const {chromium} = require("playwright")
chromium.executablePath=()=>"/usr/bin/chromium"
module.exports={chromium}
