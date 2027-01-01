# Install Premiere MCP Agent once (CCX)

Use this for day-to-day editing. **Load & Watch** in the UXP Developer
Tool (UDT) is for developing an unpackaged plugin, not a permanent install.

Three things are separate: the installed plugin, the local Node proxy,
and a running Premiere panel. A package survives restarts; a running proxy
or an open panel is not guaranteed to do so.

## Before installing

1. Use a trusted checkout. Review `panel/manifest.json`, `index.html` and
   `main.js`: this panel requests full file access and can evaluate scripts.
   Keep the proxy on **127.0.0.1:3001**. It does not authenticate clients;
   do not expose it on a LAN or to the internet.
2. Check the installed version in Creative Cloud Desktop → Manage Plugins
   or with UPIA below. If it is newer or the files differ, preserve that
   build and compare before installing. A matching plugin ID alone does not
   mean the files match.
3. Save work and finish exports before installation. If Adobe asks to close
   Premiere, close it normally when safe. Unload any UDT development copy
   first: the proxy uses the most recently connected panel.

## Package

From UDT, **Add Plugin → `panel/manifest.json` → ••• → Package**.
Choose an output folder outside `panel/`. There is no need to load the
panel in a running Premiere instance to package it.

Keep plugin ID `com.premieremcp.agent` stable for independent builds.
Use a new manifest version for each changed build. The current panel
contains only HTML and JavaScript; no platform-specific native add-ons.
The CCX should contain only `manifest.json`, `index.html` and `main.js`,
with a single `premierepro` host object. Do not rename a hand-made ZIP,
copy files into Adobe's installation folders, or edit those folders in place.

## Install and confirm registration

Double-click the trusted `.ccx` in Creative Cloud Desktop and review its
permissions, or use Adobe's Unified Plugin Installer Agent (UPIA). Replace
the package path below with the actual path. Check both **Enabled** and
the version of **Premiere MCP Agent** in the second list, not just the
installer's exit code.

**Windows / PowerShell**

```powershell
$upia = Join-Path $env:CommonProgramFiles 'Adobe\Adobe Desktop Common\RemoteComponents\UPI\UnifiedPluginInstallerAgent\UnifiedPluginInstallerAgent.exe'
$ccx = (Resolve-Path '.\com.premieremcp.agent_premierepro.ccx').Path
& $upia /list all
# Only install if this is the intended new build.
& $upia /install $ccx
& $upia /list all
```

**macOS / Terminal**

```sh
upia="/Library/Application Support/Adobe/Adobe Desktop Common/RemoteComponents/UPI/UnifiedPluginInstallerAgent/UnifiedPluginInstallerAgent.app/Contents/MacOS/UnifiedPluginInstallerAgent"
ccx="$PWD/com.premieremcp.agent_premierepro.ccx"
"$upia" --list all
# Only install if this is the intended new build.
"$upia" --install "$ccx"
"$upia" --list all
```

The common **External** install locations for independently distributed
builds are:

- Windows: `%APPDATA%\Adobe\UXP\Plugins\External\com.premieremcp.agent_<version>`
- macOS: `$HOME/Library/Application Support/Adobe/UXP/Plugins/External/com.premieremcp.agent_<version>`

Use these locations for **read-only** comparison. Their presence alone
does not prove which installer was used or whether the plugin is enabled.

## Each editing session

1. After installing the repository's Node dependencies, start `npm run proxy`
   if it is not already running. Do not start a second copy.
2. In Premiere, open **Window → UXP Plugins → Premiere MCP Agent** if the
   panel was not restored. The panel should show `connected`. No UDT
   Load/Reload is needed for a packaged installation.
3. From the checkout, run:

```sh
node scripts/panel-doctor.mjs --files-only
node scripts/panel-doctor.mjs
```

The first command checks the manifest and compares both payload files,
normalizing CRLF/LF and the single-host representation. The second also
checks `ppro_echo` and `ppro_env` via `scripts/call.mjs` on the default
loopback endpoint. It prints whether a project and sequence are open,
not their names or paths. Neither command edits a project. A file mismatch
and a live connection are reported separately; any failed check exits
nonzero. The live check rejects the repository's fake panel.

- **Proxy answered, no panel:** open the installed panel. A listening
  port, an MCP tool list or an installed directory is not a live echo.
- **File mismatch:** compare the exact versions and sources on each machine.
  A packaged panel is a snapshot. Pulling Git changes or reloading an
  installed panel will not replace its files. Repackage and install an
  updated version after review.
- **Rollback:** use Creative Cloud Desktop → Manage Plugins to disable
  the new build and reinstall a previously verified package if necessary.
  Keep your source checkout and saved projects separate from this process.

## Verification example

With the `0.1.0` panel from commit `5c18677` on Windows, Adobe UPIA
reported **Enabled** in Premiere Pro 27.0.0. The installed files matched
the checkout, and a normal Premiere launch connected to the existing
loopback proxy without a UDT Load. Both `ppro_echo` and `ppro_env`
returned 27.0.0 without a project open. This is a startup and connectivity
check, not a test of editing or exporting. A `0.1.1` External folder on
macOS is a distinct build until its files are compared.

References: Adobe [package a UXP plugin](https://developer.adobe.com/premiere-pro/uxp/plugins/distribution/package/)
and [install with Creative Cloud or UPIA](https://developer.adobe.com/uxp/guides/how-to/distribution/install/).
