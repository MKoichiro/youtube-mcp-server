# Connect on Windows or WSL2 and authorize Google access

[日本語](./ja/connections.md)

This guide covers local use of YouTube MCP Server v1.0.0.
To read public video information and transcripts, start the server and connect an MCP client.
To read your private playlists as well, authorize Google access in a terminal in the same environment as the server.
For initial setup, see the [README](../../README.md).
For tool inputs and results, see the [tool reference](./tools.md).

## Choose where to run the server

If the server runs on Windows, use Node.js and npm installed on Windows.
If it runs in WSL2, use Node.js and npm installed inside WSL2.
The server requires Node.js 24.x or 26 and later.
Run `node --version` in the environment that starts the server to check its version.
The `npx` commands below specify `@bird-at-nemo/youtube-mcp-server@1.0.0`.
The `-y` option skips the confirmation prompt when fetching the package.

| Feature                      | Requirements in the server environment                                                                                                              |
| ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| All tools                    | An API key from a project with YouTube Data API v3 enabled. Set `YOUTUBE_API_KEY` when starting the server.                                         |
| Transcripts of public videos | A user cache where the server can save and run `yt-dlp` to retrieve subtitles. The first download requires access to GitHub Releases.               |
| Playlists                    | An OAuth client configuration JSON file for a desktop app, a browser for consent, and a credential store for the OS user to save the authorization. |

Windows and WSL2 have separate credential stores.
For example, a server running in WSL2 can only use channels registered in WSL2.
If you use playlists in both environments, authorize Google access once in each.

## Start the server from the client (stdio)

With stdio, the MCP client starts the server as a child process and communicates over standard input and output.
In the client's local MCP server settings, enter the command for your environment.
Pass each argument as a separate entry, in the order shown.

| Server environment | Command   | Arguments                                                             |
| ------------------ | --------- | --------------------------------------------------------------------- |
| Windows            | `cmd.exe` | `/d`, `/c`, `npx.cmd`, `-y`, `@bird-at-nemo/youtube-mcp-server@1.0.0` |
| WSL2 (Ubuntu)      | `npx`     | `-y`, `@bird-at-nemo/youtube-mcp-server@1.0.0`                        |

On Windows, `/d` disables Command Prompt's AutoRun commands, and `/c` runs the following `npx.cmd` command and exits.
In either environment, set `YOUTUBE_API_KEY` in the client's environment variables for the server, then connect.
If the command works in your terminal but the client cannot find it, check the paths to Node.js and npm in the client.

Once connected, the client lists all four tools, even before you authorize Google access.
Call `get-video-info` with the following input.
If the returned array contains the public video's title in the first item's `result.title`,
you have confirmed both server startup and access to the YouTube API.

```json
{ "videos": [{ "video": "dQw4w9WgXcQ" }] }
```

## Start the server in a terminal and connect by URL (Streamable HTTP)

With HTTP, you start the server first, then register its URL in the MCP client.
Set `YOUTUBE_API_KEY` in the terminal that starts the server.
Replace `replace_with_your_api_key` with your key in the commands below.

On Windows, run the following in PowerShell.

```powershell
$env:YOUTUBE_API_KEY = 'replace_with_your_api_key'
npx.cmd -y '@bird-at-nemo/youtube-mcp-server@1.0.0' --transport http
```

In WSL2, run the following in Bash.

```bash
export YOUTUBE_API_KEY='replace_with_your_api_key'
npx -y '@bird-at-nemo/youtube-mcp-server@1.0.0' --transport http
```

The `--transport http` option selects HTTP.
When `server.started` appears on standard error, leave the terminal open.
In an MCP client in the same environment, select Streamable HTTP and enter `http://127.0.0.1:3000/mcp`.
Once connected, you can call tools with the same arguments as over stdio.
To stop the server, press `Ctrl+C` in the terminal that started it.

### Change the port or allowed hosts and origins

| Server environment variable | Default                     | Purpose                                                                             |
| --------------------------- | --------------------------- | ----------------------------------------------------------------------------------- |
| `HTTP_PORT`                 | `3000`                      | Listening port from `1` to `65535`. Update the client URL when you change the port. |
| `HTTP_ALLOWED_HOSTS`        | `localhost,127.0.0.1,[::1]` | Host names accepted in the HTTP `Host` header.                                      |
| `HTTP_ALLOWED_ORIGINS`      | `localhost,127.0.0.1,[::1]` | Host names accepted in the HTTP `Origin` header when the request includes it.       |

Setting an allowlist replaces its default entries.
Enter comma-separated host names without schemes, ports, or wildcards.
For example, with `HTTP_PORT=3100`, the client connects to `http://127.0.0.1:3100/mcp`.
A path other than `/mcp` returns `404`. A `Host` or `Origin` outside its allowlist returns `403`.

The server listens on `127.0.0.1` regardless of the allowlist settings.
If you connect an external client, authenticate the user before the request reaches the server.
Google's read-only consent authorizes the server to access YouTube.

## Authorize Google access to playlists for the first time

1. In Google Cloud, enable YouTube Data API v3 and create an OAuth client for a desktop app.
   Download its configuration JSON file and store it where only you can read it.
2. Open a separate terminal as the same OS user that runs the MCP server.
   Prepare the credential store for your environment as described below.
3. Run the initial login command in that terminal, passing the path to the JSON file with `--client-file`.
   The authentication command itself can run without `YOUTUBE_API_KEY`.

| Environment   | Credential storage and setup                                                                                                                                                              |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Windows       | The server uses Windows PowerShell and the per-user Data Protection API (DPAPI) to store the authorization record under `LOCALAPPDATA`.                                                   |
| WSL2 (Ubuntu) | Set up and unlock a default Secret Service collection in the user's D-Bus session. The server requires `/usr/bin/busctl`, `/usr/bin/flock`, and the `dbus` module for `/usr/bin/python3`. |

In Windows PowerShell, supply the path to the saved JSON file.

```powershell
npx.cmd -y '@bird-at-nemo/youtube-mcp-server@1.0.0' auth login --client-file 'C:\path\to\desktop-client.json'
```

In WSL2 Bash, supply a path readable from WSL2.

```bash
npx -y '@bird-at-nemo/youtube-mcp-server@1.0.0' auth login --client-file '/path/to/desktop-client.json'
```

Open the URL printed in the terminal in a browser on the same PC.
Select the YouTube channel you want to register and grant read-only access.
You can use a Windows browser when starting login from WSL2.
The browser returns the result to the command. When registration succeeds, the terminal displays the channel ID.
The first channel you register becomes active.
From your connected MCP client, call `list-my-playlists` with `{}` to see the playlists that channel owns.

## Add a channel, switch channels, or disconnect all channels

In a terminal in the server environment, replace the arguments after the package name in the login example
with the arguments for your task. For example, to switch the active channel in WSL2, run the following command.

```bash
npx -y '@bird-at-nemo/youtube-mcp-server@1.0.0' auth use
```

| Task                                        | Arguments     | What happens                                                                                                                                                     |
| ------------------------------------------- | ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Add or reauthorize a channel                | `auth login`  | The command uses the saved client configuration for consent. When you add another channel, the previously active channel stays active.                           |
| Switch the active channel                   | `auth use`    | Check the names and IDs and enter the number for your chosen channel. `[active]` marks the current selection. The next playlist request uses your new selection. |
| Disconnect all channels in this environment | `auth logout` | The server stops using all registered channels. It removes each channel's authorization from the credential store as Google confirms revocation.                 |

After switching, call `list-my-playlists` with `{}` to start at the new channel's first page, even on a running server.
After disconnecting all channels, you can still use the API key to retrieve public video information and transcripts.
To reconnect in the same environment, run `auth login` without `--client-file`. The client configuration is still saved.

## Restore access to playlists

| Symptom                                                 | What to do                                                                                                                                                 |
| ------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `3203` after restarting WSL2                            | Unlock the credential store for the OS user that runs the server and retry the list request on the same MCP connection.                                    |
| `3201` indicating that Google authorization is required | Check which OS and user started the server, then run the login command shown in the error message in that environment.                                     |
| `2008` with an old cursor after switching channels      | Start at the new channel's first page. If `3210` occurs when the channel changes during a request, check the active channel and start again.               |
| You interrupted logout or could not confirm revocation  | Run `auth logout` again in the same environment to finish disconnecting the remaining channels.                                                            |
| `3202` after disconnecting in another environment       | Revocation can also affect other environments using the same Google account and Cloud project. Run `auth login` in the environment you want to keep using. |

For other codes and recovery steps, see the [error guide](./errors.md).

## Tested environments

Testing was completed on November 27, 2026, using the repository build that implements the v1.0.0 features (`de1038a`).
The environments were Windows with WSL2 stopped, and Ubuntu running in WSL2.
Private playlist retrieval and channel switching were verified locally over both stdio and Streamable HTTP.
