# Contributing to Glass

Thank you for considering contributing to **Glass by Pickle**! Contributions make the open-source community vibrant, innovative, and collaborative. We appreciate every contribution you make—big or small.

This document guides you through the entire contribution process, from finding an issue to getting your pull request merged.

---

## 🚀 Contribution Workflow

To ensure a smooth and effective workflow, all contributions must go through the following process. Please follow these steps carefully.

### 1. Find or Create an Issue

All work begins with an issue. This is the central place to discuss new ideas and track progress.

-   Browse our existing [**Issues**](https://github.com/pickle-com/glass/issues) to find something you'd like to work on. We recommend looking for issues labeled `good first issue` if you're new!
-   If you have a new idea or find a bug that hasn't been reported, please **create a new issue** using our templates.

### 2. Claim the Issue

To avoid duplicate work, you must claim an issue before you start coding.

-   On the issue you want to work on, leave a comment with the command:
    ```
    /assign
    ```
-   Our GitHub bot will automatically assign the issue to you. Once your profile appears in the **`Assignees`** section on the right, you are ready to start development.

### 3. Fork & Create a Branch

Now it's time to set up your local environment.

1.  **Fork** the repository to your own GitHub account.
2.  **Clone** your forked repository to your local machine.
3.  **Create a new branch** from `main`. A clear branch name is recommended.
    -   For new features: `feat/short-description` (e.g., `feat/user-login-ui`)
    -   For bug fixes: `fix/short-description` (e.g., `fix/header-rendering-bug`)

### 4. Develop

Write your code! As you work, please adhere to our quality standards.

-   **Code Style & Quality**: Our project uses `Prettier` and `ESLint` to maintain a consistent code style.
-   **Architecture & Design Patterns**: All new code must be consistent with the project's architecture. Please read our **[Design Patterns Guide](https://github.com/pickle-com/glass/blob/main/docs/DESIGN_PATTERNS.md)** before making significant changes.

### 5. Create a Pull Request (PR)

Once your work is ready, create a Pull Request to the `main` branch of the original repository.

-   **Fill out the PR Template**: Our template will appear automatically. Please provide a clear summary of your changes.
-   **Link the Issue**: In the PR description, include the line `Closes #XXX` (e.g., `Closes #123`) to link it to the issue you resolved. This is mandatory.
-   **Code Review**: A maintainer will review your code, provide feedback, and merge it.

---

# Developing

### Prerequisites

Ensure the following are installed:
- [Node.js v20.x.x](https://nodejs.org/en/download)
- [Python](https://www.python.org/downloads/)
- (Windows users) [Build Tools for Visual Studio](https://visualstudio.microsoft.com/downloads/)

Ensure you're using Node.js version 20.x.x to avoid build errors with native dependencies.

```bash
# Check your Node.js version
node --version

# If you need to install Node.js 20.x.x, we recommend using nvm:
# curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.39.0/install.sh | bash
# nvm install 20
# nvm use 20
```

## Setup and Build

```bash
npm run setup
```
Please ensure that you can make a full production build before pushing code.



## Linting

```bash
npm run lint
```

If you get errors, be sure to fix them before committing.

## Testing the desktop panels

Run `npm run test:panels` on Windows to build the renderer and check theme changes, transparency, background Ask, web search and Live guide. The tests launch Electron with temporary profiles. They simulate model responses and use synthetic screenshots. No API keys are needed. To save screenshots of a single run, use `node scripts/check-search.js --dev --snapshots` after building the renderer.

## Testing Match cursor on Windows

Use a Windows desktop with Edge and Chrome installed. Run `npm run build:all` after installing the project dependencies. The cursor tests open temporary Glass, editor and browser windows. They use separate profiles and Playwright mouse events. No provider key or signed-in browser profile is needed.

| Command | Coverage |
| --- | --- |
| `npm run test:cursors` | Rebuild the renderer and Windows helper, then check the editor, native window edges, Edge and Chrome |
| `npm run test:cursors -- --browser=msedge` | Check the editor and just Edge. Use `--browser=chrome` for Chrome |
| `npm run test:cursors -- --scene=library --scene=dashboard` | Check the editor, game library and dashboard |
| `npm run test:cursors -- --browser=chrome --scene=scroll --scene=horizontal-scroll --repeat=5` | Repeat both scrolling scenarios five times in Chrome |
| `npm run test:cursors -- --public` | Also inspect the W3C button and slider examples and the MDN cursor reference over the network |
| `npm run test:cursors -- --css` | Run the Glass Cursor content script on each fixture and check CSS cursor changes and cleanup |
| `node scripts/check-cursor-extension.js` | Exercise the extension worker in an isolated Chromium profile after `npx playwright-core install chromium --no-shell` |
| `npm run test:cursors -- --strict` | Fail on any difference, including the diagnostic samples |

For a packaged Windows build, run `node scripts/check-browser-cursors.js` and `node scripts/check-pointer.js` from the directory containing `dist`. The Windows build workflow runs both checks without visiting public websites.

The browser check measures each target in the browser, then moves over the corresponding point in Ask. It compares the computed cursor of the Glass element under the pointer with the page's CSS cursor. For `auto`, the test estimates the shape from text bounds and editability. It groups equivalent Windows resize directions. This checks the renderer and native lookup together. It does not sample the physical mouse pointer.

The local pages include a game library with split buttons and overlapping menus, and a dashboard with a movable chart. The library check sweeps across the Play row in both directions, opens and closes a submenu, moves the sidebar divider and repeats the sweep. The dashboard check drags the chart by its title, resizes it from all four sides and corners, and verifies that the opposite edges stay fixed. These tests run without a game client or dashboard server.

See `output/cursor-check/browsers/` for Markdown summaries and JSON measurements by browser. The Windows workflow saves them as the `cursor-reports` artifact. Required samples include button edges, gaps, links, disabled controls, text, scrolling and splitters before and after dragging. Public pages count as required when requested. The test browser uses English to prevent translation popups from covering the targets.

The native run lists CSS-only cursors and grab states as diagnostic samples. With `--css`, the test runs the extension’s actual content script in temporary Edge and Chrome pages. Visible CSS shapes become required. For `cursor: none` the test requires a visible arrow and records the difference in the survey. Use `--strict` to count even that difference as a failure.

The separate Chromium check loads a temporary copy of the extension. It grants the copy access to a single local test origin and invokes the toolbar handler from the worker. This tests style changes, removal of temporary classes and page reloads without clicking the browser toolbar. The distributed manifest requests only `activeTab` and `scripting`.
