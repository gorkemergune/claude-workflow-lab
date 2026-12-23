# Run the benchmark on Windows

Claude Code's sandbox keeps the hidden checks out of reach. It works in WSL2, but [not on Windows itself](https://code.claude.com/docs/en/sandboxing), so everything below runs in Ubuntu inside Windows. An ordinary computer is enough.

**Status:** all rehearsals pass in WSL2 on Windows 11, with Ubuntu 26.04 and Claude Code 2.1.356. Please report what doesn't work.

## 1. Install Ubuntu

In PowerShell **as an administrator**:

```powershell
wsl --install -d Ubuntu
```

Restart if Windows asks for it, open **Ubuntu** from the Start menu, and choose a user name and password. Sessions can see the user name, and results leave it out, so take one that isn't a word, such as `dev7`. `wsl -l -v` in PowerShell should show version 2.

**Recommended** if you use this Ubuntu for nothing else: cut its connection to your Windows files and programs. In Ubuntu:

```bash
printf '\n[automount]\nenabled=false\n\n[interop]\nenabled=false\nappendWindowsPath=false\n' | sudo tee -a /etc/wsl.conf
```

Then run `wsl --shutdown` in PowerShell and open Ubuntu again.

## 2. Install the programs

Everything from here on happens in Ubuntu.

```bash
sudo apt-get update
sudo apt-get install -y bubblewrap socat git curl xz-utils
curl -fsSL https://nodejs.org/dist/v24.24.0/node-v24.24.0-linux-x64.tar.xz | sudo tar -xJ -C /usr/local --strip-components=1 --no-same-owner
curl -fsSL https://claude.ai/install.sh | bash
curl -fsSLo /tmp/chrome.deb https://dl.google.com/linux/direct/google-chrome-stable_current_amd64.deb
sudo apt-get install -y /tmp/chrome.deb
```

Chrome is needed for tasks with a page. Install it in Ubuntu, even if Windows has it. Ubuntu's own `chromium` package is a snap, which may not work here.

Close Ubuntu, open it again, and check:

```bash
node --version      # 22.15 or later
claude --version    # 2.1.352 or later
sysctl kernel.apparmor_restrict_unprivileged_userns
```

If the last command prints `= 1`, Ubuntu blocks the sandbox. [Add this profile](https://code.claude.com/docs/en/sandbox-troubleshooting#add-an-apparmor-profile-for-bubblewrap). If it prints `= 0` or finds nothing, there is nothing to do.

## 3. Get the project

Clone it into your Linux home folder, not under `/mnt/c`. Sessions can't read the home folder. Don't keep a second copy anywhere else.

```bash
cd ~
git clone https://github.com/gorkemergune/claude-workflow-lab
cd claude-workflow-lab
```

## 4. Rehearse for free

These commands need no sign-in. They use the real Claude Code with a simulated API, so they cost nothing.

```bash
npm run check:benchmark                                    # controlled: 48 sessions
npm run check:tracks                                       # community and long-horizon: a sample
node benchmark/long-horizon.mjs --phase metering --mock    # long-horizon: the 4 runs of phase 1
node benchmark/long-horizon.mjs --phase helpdesk --mock    # long-horizon: the 4 runs of phase 2
```

Everything is ready if every line under **Isolation** shows `[✓]` and every score is 1.00. Otherwise nothing starts, and the output says why.

## 5. Run it for real

**This costs money.** The controlled and long-horizon tracks refuse to start until the maintainer has approved them in `benchmark/plan.json`. Get the approved version with `git pull`, because a paid run needs a folder without changes of its own.

First, sign in with your Claude subscription. If no browser opens, open the link that it prints.

```bash
claude auth login
```

The runner reads the sign-in before every run and passes on only its access token, which lasts for hours. [Sessions can't see it](BENCHMARK.md#sign-in). If your plan's own usage runs out, the runner stops. To be sure that nothing is billed on top of your plan, turn off usage credits in [your settings](https://claude.ai/settings/usage).

Then choose **one** track. Without `--paid`, these commands show the plan and its limits. The controlled track isn't in the table, because its two approved sets are [finished](RESULTS.md#controlled).

| Track | Command | Limit |
| :- | :- | :- |
| Long-horizon, phase 1 | `node benchmark/long-horizon.mjs --phase metering --paid --max-total-usd <n>` | $15 and 3.1 hours for each of the 4 runs. [We expect](LONG_HORIZON.md#the-comparison) much less |
| Community, two topics | `node benchmark/community.mjs --topics debugging-stock,testing-shipping --model claude-sonnet-5-6 --paid --max-total-usd 18` | $18 |

The runner never starts a session that could pass the limit. The costs that it counts are Claude Code's own estimates, not the bill.

While it runs, turn off sleep in Windows and keep the Ubuntu window open. If it stops, finished runs are kept, and it prints the command that continues. A long-horizon run [goes on with stage 4 or 6](LONG_HORIZON.md#run-it) if it got that far.

## 6. Look at the results

After a long-horizon phase, do the [blind review](LONG_HORIZON.md#blind-review) before you open anything else.

The last lines name a folder in `benchmark/.runs/`. To open its `report.html`, type `\\wsl$` in the address bar of Windows Explorer and go to `Ubuntu`, `home`, your name, `claude-workflow-lab`.

Nothing is published by itself. To add a finished run to the results page:

```bash
node scripts/results.mjs --publish benchmark/.runs/<folder> --name <short-name>
```

This accepts finished paid runs of the controlled and long-horizon tracks. For the community track, follow [its own guide](COMMUNITY_BENCHMARK.md#5-judge-without-knowing).
