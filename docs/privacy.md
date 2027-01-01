# What leaves your computer?

AgentTales sends nothing over the internet unless you add a GitHub repository. Opening a link in your browser is a separate visit to that site.

## Visits to agenttales.dev

This site counts visits without cookies, and the AgentTales app collects no usage data.

The public pages, including the browser demo, send [GoatCounter](https://www.goatcounter.com/help/privacy) the page name and, when available, the site that linked to it. The counter leaves out query strings, fragments, referring page paths and anything you type. It stores nothing in your browser. The demo itself remembers its progress in the tab.

GoatCounter receives the IP address and browser headers with each request. It uses them for statistics such as country and browser and can keep them in memory for up to eight hours to recognize repeat visits. It does not save IP addresses in its statistics database. The installed app and its local demo have no counter.

## Kangentic

Nothing leaves your computer through AgentTales. When you send an answer or feedback, it goes to Kangentic on this computer. The agent that reads it may send it to its provider under your own settings.

## Backlog.md

Nothing leaves your computer through AgentTales. Answers and feedback go to the local Backlog.md command. An agent that later reads the task may share it with its provider under your settings.

## Beads

Nothing leaves your computer through AgentTales. It runs the `bd` command on this computer, with its usage reporting and automatic pushes turned off, and refuses projects kept on another server. Answers and feedback go to that local command. If you or an agent later sync Beads, they travel with its other issues. An agent that reads them may share them with its provider under your settings.

## Task Master

Nothing leaves your computer. AgentTales reads the local files in `.taskmaster`. It never contacts Task Master’s online storage, starts its model or sends answers.

## agenttales.json

Nothing leaves your computer. AgentTales reads the file and pictures in the folder you add.

## GitHub

GitHub is off by default. Adding a local clone does not turn it on. AgentTales never writes to GitHub. Follow a card’s link to comment, review or merge there.

### Turn it on for one repository

You need the GitHub command `gh` installed and signed in. If it’s in an unusual place, set `AGENTTALES_GH` to its full path. Replace OWNER and REPOSITORY in both commands with the two parts of the address after `github.com/`.

```sh
mkdir -p ~/.agenttales/github/OWNER/REPOSITORY
agenttales add ~/.agenttales/github/OWNER/REPOSITORY
```

For Project columns, put the Project’s address on its own line in `project.txt` in that folder. For example, use `https://github.com/orgs/acme/projects/3` for an organisation or `https://github.com/users/sam/projects/3` for a person. Only open items in this repository count. If the Project is private, your sign-in may need permission to read Projects.

### What GitHub receives

GitHub learns which repository, Project, issues, pull requests and pictures you ask for. It also sees your internet address, as on any visit. Your own `gh` supplies your sign-in. AgentTales never asks you for a token, stores one or displays one.

AgentTales sends no code, details of other projects, answers, browsing history or usage figures. It turns off usage reporting and update checks for the `gh` commands it runs.

- The command reads from `api.github.com`. It asks for issues and pull requests (`issues`, `pullRequests`), including the description when looking for a picture. It reads the named Project, its columns and cards (`projectsV2`, `fields`, `items`), and pictures in changed files (`pulls`, `files`, `git/blobs`).
- For pictures and films attached to merged pull requests, AgentTales visits only `private-user-images.githubusercontent.com` and `user-images.githubusercontent.com`. It uses the picture link without your GitHub sign-in and refuses redirects.

The first read can take several rounds. While AgentTales is running it checks about every two minutes, and less often when GitHub is unavailable or near its limit. Running `agenttales status` or `agenttales doctor` can also start a check. The project description shows the last successful check.

### Stop checking and remove copies

Run `agenttales remove boats`, replacing `boats` with the project name or the last part of its AgentTales page address. Checks stop within half a minute. A request already sent may finish.

The folder you made keeps titles, first paragraphs and pictures, including those from private repositories. For each question, it also keeps up to 4,000 characters from the end of the comment so you can read the context. This lets you see the last good copy offline.

Delete that folder to erase the copy. While the folder is missing, no requests are made even if it is still listed. AgentTales also keeps copies of finished work under `~/.agenttales/shipped`. Remove the matching project folder there too if you want to clear those copies.
