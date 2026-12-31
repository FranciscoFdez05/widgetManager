<p align="center">
	<a href="README.md"><img src="https://img.shields.io/badge/Espa%C3%B1ol-30363D?style=for-the-badge" alt="Leer en español" /></a>
	<a href="README.en.md"><img src="https://img.shields.io/badge/English-238636?style=for-the-badge" alt="English (current language)" /></a>
</p>

<h1 align="center">Widget Manager</h1>

<p align="center">
	<a href="https://github.com/FranciscoFdez05/widgetManager/releases/latest"><img src="https://img.shields.io/badge/version-0.7.0-3DDC97" alt="Version 0.7.0" /></a>
	<a href="https://github.com/FranciscoFdez05/widgetManager/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/FranciscoFdez05/widgetManager/ci.yml?branch=main&label=CI&logo=github" alt="CI status" /></a>
	<a href="LICENSE"><img src="https://img.shields.io/badge/license-GPL--3.0--or--later-blue" alt="GPL-3.0-or-later license" /></a>
</p>

<p align="center">
	<img src="https://img.shields.io/badge/Linux-compatible-E95420" alt="Compatible with Linux" />
	<img src="https://img.shields.io/badge/GNOME%20Shell-45%20to%2050-4A86CF" alt="GNOME Shell 45 to 50" />
	<img src="https://img.shields.io/badge/JavaScript-GJS-F7DF1E" alt="JavaScript on GJS" />
	<img src="https://img.shields.io/badge/Node.js-22-5FA04E" alt="Node.js 22 for the tests" />
</p>

Widget Manager is a GNOME Shell extension for Ubuntu that places widgets on the desktop, either on a grid or freely positioned. It also customizes the top bar, adds an applications menu and edits Ubuntu Dock. Everything is configured from a single preferences window, with no need for ArcMenu, Dash to Panel or any other extension.

> [!NOTE]
> Widget Manager is an independent project. It is not an official GNOME or Canonical (Ubuntu) product, nor is it endorsed by them.

## ✨ Features ✨

### Widgets

There are 16 types, each with 5 or 6 display styles. Outside edit mode they respond to clicks:

| Widget | What it shows | On click |
|---|---|---|
| Clock | Time and date, with optional seconds | Opens GNOME Clocks |
| Calendar | Month, week, year progress or an agenda with your events | Opens GNOME Calendar |
| Quick notes | Free text and word count | Opens the note editor |
| System monitor | CPU, RAM and disk; optionally CPU temperature, network and GPU (AMD only) | Opens System Monitor |
| Multimedia | Cover, title, artist and progress from any MPRIS player | Previous, play or pause and next buttons; the card brings the player to the front |
| Weather | Temperature, conditions, high, low and hourly forecast | Opens GNOME Weather or, if missing, the forecast on yr.no |
| Sun and moon | Next sunrise or sunset and moon phase | Same as the weather widget |
| News (RSS) | Latest entries from several RSS or Atom feeds | Opens the story in the browser |
| GitHub contributions | Total for the last year, streaks and heat map | Opens the profile |
| Pomodoro | Work and breaks, with a notification | Starts or pauses |
| World clock | Time in several time zones | Opens GNOME Clocks |
| Tasks | List with checkboxes you can tick from the desktop | Opens the list editor |
| Battery and devices | Laptop, mouse, keyboard, headphone battery... | - |
| Countdown | Time left until a date, or elapsed since it | - |
| Photo frame | Pictures from a folder, rotating on their own | Moves to the next one |
| Custom script | Output of a command of yours, at a set interval | Runs it again |

### Desktop

- **Placement** on a grid, without overlaps, or free, to the pixel. Each widget remembers its position in both modes.
- **Edit mode** to move, resize from any edge, align and duplicate with the mouse or keyboard, and undo up to 50 changes.
- **Multiple monitors**, each with its own grid.
- **Appearance** shared by all widgets or set per widget. Colors are chosen by hand or follow the GNOME style and accent.
- **Layout profiles** switched by hand or automatically, by time of day or number of monitors.
- **Backup** of the whole configuration in one file.
- **Low overhead:** widgets pause while a full-screen application covers them, and refresh when the computer wakes up or the network returns.

### Bar, menu and dock

- **Top bar:** attached or as a floating block, color and transparency (also dynamic, depending on windows), islands with their own background, visible items and a live preview.
- **Applications menu:** 24 layouts inspired by ArcMenu, written from scratch, with search, quick links and session buttons.
- **Dock:** edits Ubuntu Dock's own settings and adds distance to the edge, a custom launcher icon and islands with weather, CPU, RAM, disk, network, battery and time.

The interface is available in Spanish and English, following the system language (English for any other).

## 🖥 Requirements

### To use it

GNOME Shell 45 to 50. These are the Ubuntu versions that ship it:

| Ubuntu | GNOME Shell |
|---|---|
| 24.04 LTS | 46 |
| 24.10 | 47 |
| 25.04 | 48 |
| 25.10 | 49 |
| 26.04 LTS | 50 |

Ubuntu 22.04 and earlier are not compatible: they use a different module system.

Installation needs `glib-compile-schemas` (package `libglib2.0-bin`). The following is optional and completes some features:

| Component | What it is used for | Package |
|---|---|---|
| Ubuntu Dock or Dash to Dock, enabled | Dock page, floating dock and islands next to the dock | `gnome-shell-extension-ubuntu-dock` |
| GNOME Weather with a location | Weather location next to the dock (the time zone is used if missing) and clicking the weather widget | `gnome-weather` |
| GNOME Calendar or Evolution | Clicking the calendar widget | `gnome-calendar` |
| Preferences tool | `gnome-extensions prefs` | `gnome-shell-extension-prefs` |
| git and the repository clone | "Update" button | `git` |
| MPRIS player | Multimedia widget (Rhythmbox, Spotify, Firefox, VLC...) | Whichever you prefer |
| Internet connection | Weather, sun and moon, news and GitHub | - |

GNOME Weather and GNOME Calendar also work when installed as flatpaks.

### To develop it

- Node.js 22, the version used by the CI, for the tests. They do not work with Node.js 20. There are no npm dependencies.
- `glib-compile-schemas` and `gnome-extensions` to compile the schema and build the package.

## 📦 Installation guide ⚙

### Install from the repository

1. Check that you have GNOME Shell 45 to 50:

   ```bash
   gnome-shell --version
   ```

2. Install what is needed. Ubuntu already includes most of it:

   ```bash
   sudo apt update
   sudo apt install git libglib2.0-bin gnome-shell-extension-prefs
   ```

3. Clone the repository:

   ```bash
   git clone https://github.com/FranciscoFdez05/widgetManager.git
   cd widgetManager
   ```

4. Install the extension for your user, without `sudo`. When it finishes, the script lists any missing optional components:

   ```bash
   bash scripts/install.sh
   ```

5. Log out and back in. In an Xorg session, pressing `Alt+F2`, typing `r` and pressing Enter is enough.

6. Enable the extension and open the preferences:

   ```bash
   gnome-extensions enable widget-manager@francisco
   gnome-extensions prefs widget-manager@francisco
   ```

Keep the cloned folder: the "Update" button needs it. If you move it, install again from the new location.

### Install from the package

Without cloning anything: download the zip from the [latest version](https://github.com/FranciscoFdez05/widgetManager/releases/latest) and, in the download folder, run:

```bash
gnome-extensions install --force WidgetManager-*-gnome-shell.zip
```

Then follow steps 5 and 6 of the previous section. With the package, the "Update" button is disabled: to update, install the new zip the same way.

### Complete the optional components

The easiest way is **Preferences > General > Dependencies**, which shows the status of each one and installs what is missing, asking for the password through the GNOME dialog. From the terminal:

```bash
bash scripts/install.sh check   # checks without changing anything
bash scripts/install.sh deps    # installs what is missing with apt
```

The city in GNOME Weather has to be added by hand in that application. If you install the dock, log out and back in.

### Update

From **Preferences > General > Updates**, with "Check for updates" and "Update", or from the cloned folder:

```bash
bash scripts/install.sh update
```

Then log out and back in. Your configuration is kept. The script refuses to update if the clone has local changes or its branch does not track a remote one.

### Build the package from source

The extension is JavaScript and is not compiled, only packaged:

```bash
bash scripts/install.sh pack
```

The result is `dist/widget-manager@francisco.shell-extension.zip`.

### Uninstall

```bash
bash scripts/install.sh uninstall
```

Your configuration is kept. To delete it as well:

```bash
dconf reset -f /org/gnome/shell/extensions/widget-manager/
```

## 📋 User guide 🕹

Page and button names are written as they appear in the application.

### First steps

1. When you enable the extension, four widgets appear: clock, calendar, notes and system monitor.
2. In **Preferences > Widgets**, open "Add widget", choose a type and click the style you want.
3. On the same page, expand each widget to change its style, its card and its options (city, feeds, username, time zones...).
4. Press `Super+Alt+W` to enter edit mode, place the widgets and finish with `Esc` or "Done".
5. The top bar and the applications menu are off at first. Turn them on with "Customize the top bar" (**Top bar** page) and "Show the menu" (**Menu** page).

### Shortcuts

| Shortcut | Action |
|---|---|
| `Super+Alt+W` | Enter or leave edit mode |
| `Super+Alt+Space` | Open or close the applications menu |

In edit mode, after clicking a widget:

| Key | Action |
|---|---|
| Arrows | Move one cell, or 10 px in free mode |
| `Shift` + arrows | Resize |
| `Ctrl+D` | Duplicate |
| `Delete` | Remove |
| `Ctrl+Z` | Undo |
| `Ctrl+Shift+Z` or `Ctrl+Y` | Redo |
| `Esc` | Finish |

Each widget's menu, in its top right corner, lets you change the style, card and size, align it, duplicate it, move it to another monitor or remove it.

### Main settings

| Page | Setting | Default |
|---|---|---|
| Widgets | Placement | Grid |
| General | Cell size | 48 px |
| General | Cell spacing | 8 px |
| General | Margin to the edges | 8 px |
| General | Main monitor for widgets | The system one (`-1`) |
| Appearance | Colors | Chosen by hand |
| Appearance | Background opacity | 0.85 |
| Appearance | Corner radius | 18 px |
| Appearance | 24-hour clock | On |
| Appearance | First day of the week | Monday |
| Top bar | Customize the top bar | Off |
| Menu | Show the menu | Off |
| Menu | Layout | Categories with icons and shortcuts (`classic`) |
| Dock | Distance to the edge | 0 px |
| Dock | Information next to the dock | No indicators |

The [configuration reference](DOCUMENTATION.en.md#configuration) lists every key with its range.

### Custom script

The **Custom script** widget runs the command with `/bin/sh` as your user, limited to 15 seconds and 16 KB of output. It stays off until you turn on "Allow it to run". When you import a layout or a backup, scripts always come in disabled: review the command before enabling it.

### Privacy

Widgets only connect to Open-Meteo, the feeds you configure, `github.com` and the cover addresses reported by your player. No account or key is needed, and only what you configure is sent: the city and the GitHub username.

### Limitations

- Ubuntu's desktop icons (*Desktop Icons NG*) may sit above the widgets and capture their clicks. This has yet to be checked on Ubuntu 26.04.
- If another extension changes the top bar (Just Perfection, Blur my Shell), the settings may override each other.
- The islands next to the dock only appear with the dock at the bottom, always visible and in block style.
- GPU usage is only read with the `amdgpu` driver; Intel and NVIDIA show `n/d`.
- The agenda only knows the month shown in the GNOME date menu: at the end of a month, the last days may be missing.
- The photo frame does not apply EXIF rotation or read subfolders.

The remaining technical details are in [Limitations and private APIs](DOCUMENTATION.en.md#limitations-and-private-apis).

### Troubleshooting

| Problem | Solution |
|---|---|
| The extension is not listed | Log out and back in; check with `gnome-extensions list \| grep widget-manager` |
| It is listed but does not enable | `gsettings get org.gnome.shell disable-user-extensions` must return `false`; if it returns `true`, run `gsettings set org.gnome.shell disable-user-extensions false` |
| I do not know whether it is active | `gnome-extensions info widget-manager@francisco` must show `ACTIVE` or `ENABLED` |
| The keyboard does not respond in edit mode | Click a widget first to give the desktop focus, or use the bottom toolbar |
| "Update" is disabled | The clone cannot be found: install again from the cloned folder |
| GitHub shows "No GitHub data" | Check the username and the connection; it also happens if GitHub changes its public page |

To see the extension's errors:

```bash
journalctl -f -o cat /usr/bin/gnome-shell | grep widget-manager
```

### Documentation

- [Full documentation](DOCUMENTATION.en.md)
- [Changelog](CHANGELOG.md)

## 🤝 Contributing 🤝

Bugs and suggestions go in the [repository issues](https://github.com/FranciscoFdez05/widgetManager/issues). For code changes, create a branch and open a pull request against `main`.

The tests and the syntax check must pass before you submit it:

```bash
npm test
npm run check
```

The CI runs the same commands, validates the settings schema, builds the package and tests it in a headless GNOME Shell. New visible texts need an English translation: a test fails if one is missing.

To publish a version:

1. Raise `version-name` in `metadata.json` and `version` in `package.json`.
2. Add the changes to `CHANGELOG.md`, under the heading `## X.Y.Z - date`, and update the version badge in both READMEs.
3. Push the changes to `main`. From then on, "Check for updates" detects the new version.
4. Push the `vX.Y.Z` tag, matching `version-name`. The CI creates a draft on GitHub with the zip, `SHA256SUMS` and the changes from `CHANGELOG.md`.
5. Review the draft and publish it.

The [development guide](DOCUMENTATION.en.md#development) explains how to add widgets and languages and how to test in a nested session.

## 📜 License

[GPL-3.0-or-later](LICENSE).

GNOME, Ubuntu, GitHub and the other names mentioned belong to their owners. The menu layouts are inspired by [ArcMenu](https://gitlab.com/arcmenu/ArcMenu), without using its code. Weather data comes from [Open-Meteo](https://open-meteo.com/).

---

<p align="center">Developed with ❤ by <a href="https://github.com/FranciscoFdez05">Francisco</a></p>
