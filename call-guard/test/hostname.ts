// Imported first by a child process of a test: from here on this machine is called HOST_NAME (a container that is made anew has another name).
import os from 'node:os';
import { syncBuiltinESMExports } from 'node:module';
if (process.env.HOST_NAME) { os.hostname = () => process.env.HOST_NAME!; syncBuiltinESMExports(); }
