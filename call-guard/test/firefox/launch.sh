#!/bin/bash
# Starts a Firefox the way the suites start a Chromium: --user-data-dir names the profile, the address of the driver goes to stderr in Chromium's words.
# The process IS the browser (exec): a SIGKILL of it is a SIGKILL of Firefox.
for a in "$@"; do case "$a" in --user-data-dir=*) P="${a#*=}";; esac; done
mkdir -p "$P/downloads"; export HOME="$P" MOZ_CRASHREPORTER_DISABLE=1 MOZ_HEADLESS=1
[ -f "$P/user.js" ] || cat > "$P/user.js" <<EOF
user_pref("browser.download.folderList", 2);
user_pref("browser.download.dir", "$P/downloads");
user_pref("browser.download.useDownloadDir", true);
user_pref("browser.download.manager.showWhenStarting", false);
user_pref("browser.shell.checkDefaultBrowser", false);
user_pref("browser.startup.page", 0);
user_pref("browser.sessionstore.resume_from_crash", false);
user_pref("toolkit.startup.max_resumed_crashes", -1);
user_pref("datareporting.policy.dataSubmissionEnabled", false);
user_pref("toolkit.telemetry.enabled", false);
user_pref("app.update.enabled", false);
user_pref("app.normandy.enabled", false);
user_pref("network.proxy.type", 0);
user_pref("network.captive-portal-service.enabled", false);
user_pref("network.connectivity-service.enabled", false);
user_pref("services.settings.server", "http://127.0.0.1:9");
user_pref("extensions.update.enabled", false);
EOF
# Firefox asks the person whether the site may keep data; headless nobody answers. FF_PERSIST=allow|deny answers it, anything else leaves it open.
case "$FF_PERSIST" in allow|deny) printf 'user_pref("dom.storageManager.prompt.testing", true);\nuser_pref("dom.storageManager.prompt.testing.allow", %s);\n' $([ "$FF_PERSIST" = allow ] && echo true || echo false) >> "$P/user.js";; esac
exec "${FIREFOX:?FIREFOX: the path of the firefox binary}" --headless --no-remote --profile "$P" --remote-debugging-port=0 about:blank 2> >(sed -u 's/WebDriver BiDi listening on /DevTools listening on /' >&2)
