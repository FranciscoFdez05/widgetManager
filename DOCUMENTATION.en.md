# Widget Manager documentation

Technical details and full reference for the extension. To install it and start using it, see the [README](README.en.md).

Page and button names are written as they appear in the application.

## Contents

- [Architecture](#architecture)
- [Widgets](#widgets)
- [Desktop and edit mode](#desktop-and-edit-mode)
- [Profiles and backups](#profiles-and-backups)
- [Appearance and language](#appearance-and-language)
- [Top bar](#top-bar)
- [Applications menu](#applications-menu)
- [Dock](#dock)
- [Configuration](#configuration)
- [Data formats](#data-formats)
- [Network and privacy](#network-and-privacy)
- [Installation script](#installation-script)
- [Development](#development)
- [Limitations and private APIs](#limitations-and-private-apis)

## Architecture

The extension runs in two processes that only communicate through GSettings: GNOME Shell draws the widgets, the bar, the menu and the dock islands, and the preferences window (libadwaita) edits the settings.

### Folder structure

| Path | Contents |
|---|---|
| `extension.js` | Life cycle: creates every part in `enable()` and destroys it in `disable()` |
| `prefs.js` | Preferences window |
| `core/` | Pure logic with no GNOME dependencies: grid, layout, profiles, themes and data parsing |
| `core/locales/` | Translation dictionaries |
| `shell/` | GNOME Shell integration: desktop, bar, dock, network and sensors |
| `shell/appMenu/` | Applications menu: catalog, button, layouts and visual parts |
| `widgets/` | One module per widget, their base class and the factory that creates them |
| `prefs/` | Preferences pages and groups, and Ubuntu Dock adapters |
| `schemas/` | GSettings schema |
| `stylesheet.css` | Extension styles in GNOME Shell |
| `scripts/` | Installation and syntax check |
| `tests/` | Tests for `core/` using the Node runner |
| `.github/workflows/` | Continuous integration |

### Main parts

| Part | Role |
|---|---|
| `DesktopManager` | Creates one `DesktopController` per monitor and moves widgets between them |
| `DesktopController` | Computes a monitor's grid and keeps the widgets in sync with the saved layout |
| `WidgetFrame` | Card around each widget: dragging, handles and edit menu |
| `BaseWidget` | Base class: timers, asynchronous tasks, pausing and cleanup |
| `LayoutStore` and `LayoutHistory` | Reading and writing the layout, and undo or redo |
| `ProfileSwitcher` | Automatic profile switching |
| `TopBarController` | Bar style, islands and visible items |
| `AppMenuController` | Applications menu, its button and its shortcut |
| `DockController` and `DockInfoController` | Dock stylesheet and the islands on either side |
| `SystemEvents` | Suspend, network and full screen |
| `HttpClient` | Requests with a timeout, a maximum size and a cache |

Each part is enabled separately: if one fails, the error is logged and the rest keep working. The same applies to a failing widget or monitor.

## Widgets

### Types

Sizes are in grid cells (width x height).

| Type | Widget | Initial size | Minimum | Refresh |
|---|---|---|---|---|
| `clock` | Clock | 4x2 | 2x1 | 1 s |
| `calendar` | Calendar | 4x4 | 3x3 | 60 s |
| `notes` | Quick notes | 3x3 | 2x2 | On edit |
| `system` | System monitor | 4x3 | 3x2 | Configurable, 2 s |
| `media` | Multimedia | 6x3 | 4x2 | 1 s |
| `weather` | Weather | 4x3 | 2x2 | 30 min |
| `solar` | Sun and moon | 4x3 | 3x2 | 60 s |
| `rss` | News (RSS) | 5x4 | 3x2 | Configurable, 30 min |
| `github` | GitHub contributions | 6x3 | 4x2 | 1 h |
| `pomodoro` | Pomodoro | 3x3 | 2x2 | 1 s |
| `worldClock` | World clock | 4x3 | 3x2 | 15 s |
| `tasks` | Tasks | 4x4 | 2x2 | On edit |
| `battery` | Battery and devices | 4x3 | 2x2 | 60 s |
| `countdown` | Countdown | 4x3 | 2x1 | 15 s |
| `photos` | Photo frame | 5x4 | 2x2 | Configurable, 60 s |
| `command` | Custom script | 4x3 | 2x1 | Configurable, 60 s |

While a full-screen application covers their monitor, widgets stop reading data and repainting. The Pomodoro keeps counting and notifying. After a suspend they refresh immediately, and those that download data also do so when the network returns.

### Styles

The style is chosen when adding the widget, in its edit mode menu or on the **Widgets** page, where each one is shown as a sketch in the theme colors.

| Widget | Styles (the first is the default) |
|---|---|
| Clock | Digital (`digital`); Analog (`analog`); Minimal (`minimal`); Vertical (`stacked`): hours above minutes; Binary (`binary`): digits as dots; In words (`words`): "It is quarter past three" |
| Calendar | Month (`month`); Large day (`day`); Week (`week`); Year progress (`year`): day of the year, week and bar; Next days (`strip`); Agenda (`agenda`): events for the next 7 days, 20 at most |
| Quick notes | Note (`note`); List (`list`): each line is a bullet; Highlight (`highlight`): large text; Sticky note (`sticky`): accent background; With headline (`titled`): first line enlarged |
| System monitor | Bars (`bars`); Rings (`rings`); Compact (`compact`): percentages only; Graph (`graph`): CPU and RAM history; Gauges (`gauges`): semicircular; Vertical rings (`stackedRings`): percentage inside the ring |
| Multimedia | Full (`full`); Compact (`compact`): one row, no cover; Cover (`cover`); Controls only (`controls`); Text only (`text`): title, artist and album |
| Weather | Full (`full`); Compact (`compact`): icon and temperature; Forecast (`forecast`): hourly; Detailed (`detailed`): feels like, humidity and wind; Minimal (`minimal`) |
| Sun and moon | Full (`full`); Sun arc (`arc`); Compact (`compact`); Moon (`moon`): drawn phase; Times (`times`): sunrise, sunset and day length |
| News (RSS) | List (`list`); Headlines only (`headlines`); One at a time (`rotating`): changes every 15 s; Compact (`compact`): headline and age on one line; Highlight (`featured`): the latest one enlarged |
| GitHub contributions | Full (`full`); Map only (`heatmap`); Figures only (`stats`); Streak (`streak`): days in a row; Last week (`week`) |
| Pomodoro | Full (`full`); Ring (`ring`); Minimal (`minimal`); Bar (`bar`); Sessions (`sessions`): one dot per session in the cycle |
| World clock | List (`list`); Columns (`columns`); Analog (`analog`); Main (`primary`): first zone enlarged; Day and night (`daynight`): sun from 7:00 to 20:00, moon otherwise |
| Tasks | List (`list`); Pending only (`pending`); Progress (`progress`): completed and next; Next (`next`); Sticky note (`sticky`) |
| Battery and devices | List (`list`): with bars; Rings (`rings`); Compact (`compact`); Gauges (`gauges`); Main (`primary`): first device enlarged |
| Countdown | Days (`days`); Detailed (`detailed`): days, hours and minutes; Minimal (`minimal`); Weeks (`weeks`); Highlight (`banner`): accent background |
| Photo frame | Fill (`cover`): crops the excess; Fit (`contain`); Polaroid (`polaroid`); With caption (`caption`); Framed (`framed`) |
| Custom script | Text (`text`); Terminal (`terminal`); Large figure (`figure`); Centered (`centered`); Highlight (`highlight`) |

### Card

| Value | Look |
|---|---|
| `card` | With background |
| `transparent` | No background; the text has a shadow |
| `outline` | Border only |

### Options

They are changed by expanding the widget on the **Widgets** page. Text fields are saved when you press the apply button.

| Widget | Option | Key | Values | Default |
|---|---|---|---|---|
| Clock | Show seconds | `showSeconds` | On, off | Off |
| Clock | Show date | `showDate` | On, off | On |
| System monitor | Refresh interval (s) | `intervalSeconds` | 1 to 60 | `2` |
| System monitor | Disk path | `diskPath` | Text | `/` |
| System monitor | Show CPU temperature | `showTemperature` | On, off | Off |
| System monitor | Show network | `showNetwork` | On, off | Off |
| System monitor | Show GPU (AMD only) | `showGpu` | On, off | Off |
| Multimedia | Preferred players | `preferredPlayers` | Text | Empty |
| Multimedia | Show progress | `showProgress` | On, off | On |
| Weather | City | `city` | Text | `Madrid` |
| Weather | Units | `units` | `celsius`, `fahrenheit` | `celsius` |
| Weather | Forecast hours | `hourlyCount` | 0 to 8 | `6` |
| Sun and moon | City | `city` | Text | `Madrid` |
| News (RSS) | Title | `title` | Text | `Noticias` |
| News (RSS) | Feeds | `feeds` | Text | Empty |
| News (RSS) | Items to show | `maxItems` | 1 to 20 | `6` |
| News (RSS) | Refresh (min) | `refreshMinutes` | 5 to 240 | `30` |
| GitHub contributions | GitHub username | `username` | Text | Empty |
| GitHub contributions | Weeks to show | `weeks` | 4 to 53 | `26` |
| Pomodoro | Work (min) | `workMinutes` | 1 to 120 | `25` |
| Pomodoro | Short break (min) | `shortBreakMinutes` | 1 to 60 | `5` |
| Pomodoro | Long break (min) | `longBreakMinutes` | 1 to 120 | `15` |
| Pomodoro | Sessions until the long break | `sessionsBeforeLongBreak` | 1 to 12 | `4` |
| World clock | Time zones | `zones` | Text | `Europe/London, America/New_York, Asia/Tokyo` |
| Tasks | Title | `title` | Text | `Tareas` |
| Countdown | Title | `title` | Text | Empty |
| Countdown | Date (YYYY-MM-DD or YYYY-MM-DD HH:MM) | `target` | Text | Empty |
| Photo frame | Folder (empty = Pictures) | `folder` | Text | Empty |
| Photo frame | Change every (s) | `intervalSeconds` | 5 to 86400 | `60` |
| Photo frame | Shuffle | `shuffle` | On, off | On |
| Custom script | Allow it to run | `enabled` | On, off | Off |
| Custom script | Title | `title` | Text | Empty |
| Custom script | Command | `command` | Text | Empty |
| Custom script | Repeat every (s) | `intervalSeconds` | 2 to 86400 | `60` |

In addition, Clock, Calendar, System monitor, Weather, Sun and moon, and World clock have the "Application to open on click" option (`appId`), which takes a `.desktop` identifier. When empty, it opens the matching GNOME application, including the known flatpak and snap versions.

### Details by widget

- **Notes and tasks:** written in a text box of up to 10,000 characters. In tasks, each line is one task and completed ones start with `[x]`.
- **System monitor:** the temperature comes from `/sys/class/hwmon` and GPU usage from `gpu_busy_percent`. The graph keeps 60 samples. Missing data is shown as `n/d`.
- **Weather:** the hourly forecast is only shown if the card is at least 150 px tall.
- **Sun and moon:** computed locally; the network is only used to turn the city into coordinates.
- **Battery:** reads UPower and includes the peripherals that report their charge.
- **Countdown:** accepts `YYYY-MM-DD` or `YYYY-MM-DD HH:MM`, in local time.
- **Photo frame:** reads up to 2000 JPEG, PNG, WebP, AVIF, GIF or HEIF pictures from one folder. When empty, it uses the Pictures folder. `~` is accepted.
- **Custom script:** runs the command with `/bin/sh`, one run at a time, for 15 seconds at most. It shows up to 16 KB and 60 lines, errors included, without color codes; "Large figure" only uses the first line.

## Desktop and edit mode

### Placement

- **Grid:** widgets snap to cells and do not overlap. The grid fills the work area from edge to edge.
- **Free:** each widget stays at the exact pixel and may overlap others. The first time you switch to this mode, it appears where it was on the grid.

Each widget stores both positions, so switching modes loses nothing.

### Mouse

1. Drag the widget to move it, or an edge or corner to resize it. An outline shows where it will end up and, when resizing, its size.
2. If you drop it on another widget on the grid, it goes to the nearest free space.
3. If there is no space, or if it collides with another one while resizing, the outline turns red and the widget goes back to its place.

### Widget menu

| Action | Grid | Free |
|---|---|---|
| Style and card | Yes | Yes |
| Sizes 2x2, 4x2, 4x4, 6x2, 2x4 and 6x4 | Yes | Yes |
| Move to another monitor, duplicate and remove | Yes | Yes |
| Align the row or column and match height or width | Yes | No |
| Bring to front and send to back | No | Yes |

### Keyboard

The [README](README.en.md#shortcuts) lists the keys. The arrows jump over any widgets in between. The keyboard only works while the desktop has focus, which it gets when you click a widget.

### History

It keeps the last 50 layout changes, including those made from the preferences. It lives in memory and is cleared when you lock the screen, log out or disable the extension.

### Arrange

On the **Widgets** page, only with the grid and on the main monitor:

- "Auto-arrange" rearranges the widgets in rows, without gaps.
- "Compact upwards" moves each widget up to the first gap in its column.
- "Align rows" lines up the top edge of widgets that share a row.

### Multiple monitors

Each screen has its own grid. New widgets appear on the main monitor. When a screen is disconnected its widgets are hidden, and they come back when it is connected again.

## Profiles and backups

### Layout profiles

A profile stores the whole layout, with notes, tasks and the options of each widget. With "Include appearance, bar, menu and dock" it also stores those settings, except the shortcuts and Ubuntu Dock's own. The limit is 30 profiles, with names of up to 40 characters.

The current layout can be exported and imported as JSON from the same group.

### Automatic switching

Rules work by time of day or by number of monitors:

1. The first matching rule applies. A time range may cross midnight and does not include its end time.
2. A rule only acts when it starts to match. If you then load another profile by hand, it is respected.
3. Before switching, the layout is saved to the loaded profile or, if there was none, to one named "Anterior al cambio automatico".
4. Profiles are not switched in edit mode.

With time rules, the check runs every 30 seconds.

### Backup

**Preferences > General > Backup** exports the whole configuration to a JSON file, including profiles, rules and shortcuts. It does not include Ubuntu Dock's own settings. When importing, invalid values are ignored and scripts come in disabled, including those inside profiles. The file cannot be larger than 4 MB.

It can also be done from the terminal, but then **scripts are not disabled** on restore:

```bash
dconf dump /org/gnome/shell/extensions/widget-manager/ > widget-manager.conf
dconf load /org/gnome/shell/extensions/widget-manager/ < widget-manager.conf
```

## Appearance and language

Color, opacity, radius and font are shared. Each widget can have its own opacity and radius with "Custom style".

With "Follow GNOME", cards use the system's light or dark style and, since GNOME 47, its accent color.

The language follows the system: Spanish, English and, for any other, English.

## Top bar

While "Customize the top bar" is off, the extension does not touch the bar. The options are split into subpages, each with its own preview:

| Subpage | Options |
|---|---|
| Shape | Attached or floating block, and height |
| Floating block | Distance, radius, shadow and border. Only shown with the block style |
| Background | Color, opacity and dynamic transparency |
| Islands | Separate background per item, sharing color, opacity and radius |

- **Dynamic transparency** changes the opacity when a window touches the bar. While you drag a window, it updates when you drop it.
- **Islands** with the bar at 0% opacity look like loose pills.
- The **preview** has a button that simulates a maximized window.
- The **clock format** changes `clock-show-weekday`, `clock-show-date` and `clock-show-seconds` in `org.gnome.desktop.interface`, so it affects the whole session.
- GNOME only shows the keyboard layout if there is more than one, and the accessibility menu if it is enabled in Settings.

## Applications menu

It is configured on the **Menu** page and opened with the bar button or `Super+Alt+Space`. `Super+Space` already switches the input source in GNOME.

It includes accent-insensitive search, shortcuts to Files, Settings and Terminal, and buttons to lock, log out, suspend, restart and power off. You can change the position, icon, text, size, colors and contents.

### Menu layouts

They are grouped as in ArcMenu and chosen by clicking their sketch.

| Group | Layout | Name in preferences | What it shows | ArcMenu equivalent |
|---|---|---|---|---|
| Traditional | `classic` | Categories with icons and shortcuts | Search with power button; categories with icons, quick links and session below; applications on the right | Brisk |
|  | `sidebar-places` | Browsable list and places column | List that goes from categories to applications, search at the bottom and a column with user, places, quick links and session | ArcMenu |
|  | `categories-right` | Text categories and applications | Search with power button; text categories on the left and applications | Budgie |
|  | `categories-hover` | Categories on hover | Categories chosen on hover, no search, and a link to Activities | GNOME Menu |
|  | `rail-categories` | Favorites rail and categories | Favorites and session rail, search, categories with icons and applications | Mint |
|  | `header-categories` | User header and categories | Header with user, quick links and power; search, categories with icons and applications | Whisker |
| Modern | `grid` | Pinned and most used | Pinned grid, most used in two columns and a footer with the user | 11 |
|  | `pinned-list` | Pinned grid | Pinned grid and a footer with the user | a.z. |
|  | `header-grid` | Header with search and categories | Header with user and search; categories with session below and a grid | Enterprise |
|  | `rail-grid` | Large avatar and grid | Icons at the bottom of the rail, large avatar, search and grid | Insider |
|  | `tabs` | Tabs at the bottom | User header, search, browsable categories and 5 tabs at the bottom | Plasma |
|  | `folders` | Grid and folders at the bottom | Large icon grid with GNOME folders as buttons at the bottom | Pop |
|  | `two-column` | Grid and places column | Grid of all applications and a column with user, places, quick links and session | Redmond |
|  | `sleek` | Pinned and column with avatar | Pinned grid and a column with a large avatar, places and power | Sleek |
|  | `icon-categories` | Narrow with browsable categories | Narrow: rail with user, places and session, browsable categories and search at the bottom | tognee |
|  | `dash` | Grid and categories at the bottom | Large icon grid with categories as icons at the bottom | Unity |
|  | `rail-list-tiles` | Rail, list and tiles | Icon rail, full list with search at the bottom and pinned tiles | Windows |
|  | `zest` | Places on the left and search at the bottom | Left column with user, places and session; categories, applications and search at the bottom | Zest |
| Touch | `centered-grid` | Large icon grid | Grid of all applications with icons 50% larger | Chromebook |
|  | `paged-grid` | Grid or categories | Grid with buttons to switch to categories | Elementary |
| Launchers | `overview` | GNOME application grid | No menu: the button opens the GNOME application grid | GNOME Overview |
|  | `runner` | Search only, centered | Just a search box, opened at the center of the bar | Runner |
| Alternative | `raven` | Full-height side panel | Full-height panel with an icon rail | Raven |
|  | `compact` | Compact: a single list | A single list with favorites, most used and all | None |

- Each layout adapts the configured width to its shape, with a minimum of 280 px.
- Grids use at most the configured columns, and fewer if they do not fit.
- Browsable categories show the list and, when you click one, its applications with a back button.
- Places are the user folders that exist: home, Documents, Downloads, Pictures, Music and Videos.

## Dock

The **Dock** page edits the settings of Ubuntu Dock or Dash to Dock, and only shows the options that exist in the installed version:

| Subpage | Options |
|---|---|
| Position and size | Position, attached or block style, icons, length and monitors |
| Floating block and launcher | Distance to the edge and applications button icon |
| Information next to the dock | Indicators on each side, weather city and island appearance |
| Behavior | Automatic and intelligent hiding, delays, pressure, animation, click, scroll, previews and isolation |
| Appearance | Fixed or dynamic transparency, color, corners, indicators and backlight |
| Content | Favorites, running, trash, drives and applications button |

"Show the dock" enables or disables the system's dock extension, the same one shown in the Extensions application.

Dock settings are stored in `org.gnome.shell.extensions.dash-to-dock` and remain when Widget Manager is disabled. The distance, the icon and the islands belong to this extension and disappear when it is disabled. The distance and the icon are applied with a stylesheet at `~/.cache/widget-manager/dock.css`.

### Islands next to the dock

They fill the space on each side with the indicators you choose. Each indicator goes on the left, on the right or nowhere. Right-clicking an island changes its indicators and the city.

They are only shown with the dock at the bottom, always visible and in block style, and if there is room. They do not read data while hidden. The weather is always in degrees Celsius.

Without a city, the location is the first one saved in GNOME Weather or, if there is none, the city of the time zone.

## Configuration

Everything is stored in GSettings, under `/org/gnome/shell/extensions/widget-manager/`. There are no configuration environment variables.

To change a key from the terminal, for example a shortcut:

```bash
gsettings --schemadir ~/.local/share/gnome-shell/extensions/widget-manager@francisco/schemas \
  set org.gnome.shell.extensions.widget-manager toggle-edit-mode "['<Super><Alt>e']"
```

### Layout and profiles

| Key | Description | Values | Default |
|---|---|---|---|
| `layout` | Widget layout, as [JSON](#layout) | Text | 4 widgets |
| `placement-mode` | Grid or free placement | `grid`, `free` | `'grid'` |
| `show-grid` | Show the grid in edit mode | `true`, `false` | `true` |
| `cell-size` | Cell side, in pixels | 24 to 160 | `48` |
| `cell-gap` | Cell spacing, in pixels | 0 to 48 | `8` |
| `grid-margin` | Margin between the work area and the grid, in pixels | 0 to 200 | `8` |
| `monitor-index` | Main monitor for widgets; `-1` is the system one | -1 to 16 | `-1` |
| `toggle-edit-mode` | Edit mode shortcut | List | `['<Super><Alt>w']` |
| `profiles` | Saved profiles, as [JSON](#profiles) | Text | `'{}'` |
| `profile-rules` | Automatic switching rules, as [JSON](#rules) | Text | `'[]'` |

### Appearance

| Key | Description | Values | Default |
|---|---|---|---|
| `theme-mode` | Colors chosen by hand or following GNOME | `manual`, `auto` | `'manual'` |
| `card-color` | Card background | Text | `'#1e1e22'` |
| `card-opacity` | Card background opacity | 0 to 1 | `0.85` |
| `foreground-color` | Text color | Text | `'#ffffff'` |
| `accent-color` | Accent color | Text | `'#e0609a'` |
| `corner-radius` | Corner radius, in pixels | 0 to 64 | `18` |
| `font-family` | Font; empty uses the theme's | Text | `''` |
| `clock-24h` | 24-hour format | `true`, `false` | `true` |
| `calendar-first-day` | First day of the week; `0` is Sunday | 0 to 6 | `1` |

### Top bar and its islands

| Key | Description | Values | Default |
|---|---|---|---|
| `topbar-enabled` | Apply the top bar settings | `true`, `false` | `false` |
| `topbar-color` | Background color | Text | `'#000000'` |
| `topbar-opacity` | Background opacity | 0 to 1 | `0.0` |
| `topbar-show-activities` | Show Activities | `true`, `false` | `true` |
| `topbar-show-clock` | Show the clock | `true`, `false` | `true` |
| `topbar-clock-position` | Clock position | `left`, `center`, `right` | `'center'` |
| `topbar-show-quick-settings` | Show quick settings | `true`, `false` | `true` |
| `topbar-show-keyboard` | Show the keyboard layout | `true`, `false` | `true` |
| `topbar-show-a11y` | Show the accessibility menu | `true`, `false` | `true` |
| `topbar-style` | Attached to the top or floating block | `docked`, `floating` | `'docked'` |
| `topbar-height` | Height in pixels; `0` uses the theme's | 0 to 64 | `0` |
| `topbar-margin` | Distance to the edges, as a block | 0 to 48 | `6` |
| `topbar-radius` | Corner radius, as a block | 0 to 32 | `12` |
| `topbar-border-width` | Border thickness, as a block; `0` is no border | 0 to 6 | `0` |
| `topbar-border-color` | Border color, as a block | Text | `'#ffffff'` |
| `topbar-border-opacity` | Border opacity, as a block | 0 to 1 | `0.15` |
| `topbar-shadow` | Shadow, as a block | `true`, `false` | `false` |
| `topbar-island-items` | Items with an island: `appMenu`, `activities`, `clock`, `keyboard`, `a11y`, `quickSettings` | List | `[]` |
| `topbar-island-color` | Island color | Text | `'#ffffff'` |
| `topbar-island-opacity` | Island opacity | 0 to 1 | `0.15` |
| `topbar-island-radius` | Island radius; `99` is a pill | 0 to 99 | `99` |
| `topbar-dynamic-opacity` | Dynamic transparency | `true`, `false` | `false` |
| `topbar-window-opacity` | Opacity when a window touches the bar | 0 to 1 | `0.9` |

### Menu

| Key | Description | Values | Default |
|---|---|---|---|
| `appmenu-enabled` | Show the menu | `true`, `false` | `false` |
| `appmenu-layout` | Menu layout | [24 layouts](#menu-layouts) | `'classic'` |
| `appmenu-position` | Button position on the bar | `left`, `center`, `right` | `'left'` |
| `appmenu-show-icon` | Show the button icon | `true`, `false` | `true` |
| `appmenu-icon` | Icon: theme name or path to an image | Text | `'view-app-grid-symbolic'` |
| `appmenu-label` | Button text; empty is icon only | Text | `''` |
| `appmenu-width` | Width in pixels | 280 to 1400 | `640` |
| `appmenu-height` | Height in pixels | 280 to 1200 | `540` |
| `appmenu-grid-columns` | Maximum grid columns | 3 to 10 | `6` |
| `appmenu-grid-icon-size` | Grid icons, in pixels | 24 to 96 | `48` |
| `appmenu-list-icon-size` | List icons, in pixels | 16 to 48 | `24` |
| `appmenu-background-color` | Background color | Text | `'#1e1e22'` |
| `appmenu-opacity` | Background opacity | 0 to 1 | `0.95` |
| `appmenu-foreground-color` | Text color | Text | `'#ffffff'` |
| `appmenu-radius` | Corner radius | 0 to 40 | `16` |
| `appmenu-show-recent` | Show the most used applications | `true`, `false` | `true` |
| `appmenu-show-quick-links` | Show shortcuts to Files, Settings and Terminal | `true`, `false` | `true` |
| `appmenu-show-session-buttons` | Show the session buttons | `true`, `false` | `true` |
| `appmenu-show-user` | Show the user name | `true`, `false` | `true` |
| `appmenu-toggle` | Menu shortcut | List | `['<Super><Alt>space']` |

### Dock and indicators

| Key | Description | Values | Default |
|---|---|---|---|
| `dock-margin` | Distance from the dock to the edge, in pixels | 0 to 64 | `0` |
| `dock-show-apps-icon` | Launcher icon: theme name or path; empty uses the theme's | Text | `''` |
| `dock-info-left` | Indicators on the left: `weather`, `cpu`, `memory`, `disk`, `network`, `battery`, `clock` | List | `[]` |
| `dock-info-right` | Indicators on the right, with the same values; if one is on both sides, the left one counts | List | `[]` |
| `dock-info-weather-city` | Weather city; empty uses the system location | Text | `''` |
| `dock-info-color` | Island background | Text | `'#1e1e1e'` |
| `dock-info-opacity` | Island opacity | 0 to 1 | `0.8` |
| `dock-info-radius` | Island corner radius | 0 to 99 | `16` |

### Internal state

Written by the extension and not included in backups.

| Key | Description | Values | Default |
|---|---|---|---|
| `edit-mode` | Edit mode is on | `true`, `false` | `false` |
| `grid-columns` | Columns in the current grid | Integer | `0` |
| `grid-rows` | Rows in the current grid | Integer | `0` |
| `active-monitor-index` | Main monitor once resolved | Integer | `0` |
| `active-profile` | Last profile loaded | Text | `''` |
| `applied-rule` | Last rule applied | Text | `''` |

## Data formats

### Layout

```json
{
  "version": 1,
  "widgets": [
    {
      "id": "clock-default",
      "type": "clock",
      "col": 0, "row": 0, "w": 4, "h": 2,
      "variant": "digital",
      "cardStyle": "card",
      "config": {"showSeconds": false},
      "style": {"cardOpacity": 0.6, "cornerRadius": 12},
      "free": {"x": 40, "y": 40, "width": 220, "height": 104},
      "monitor": 1
    }
  ]
}
```

- `col`, `row`, `w` and `h` are in cells, and `free` is in pixels from the corner of the widget area.
- `free` and `monitor` are optional. Without `monitor`, the widget follows the main monitor.
- The list order is the stacking order: the last one is on top.
- Invalid, repeated or unknown entries are discarded without affecting the rest.

### Profiles

```json
{"Work": {"version": 1, "widgets": [], "settings": {"card-opacity": "0.85"}}}
```

`settings` is optional and stores each value as GVariant text.

### Rules

```json
[
  {"kind": "time", "profile": "Night", "from": "22:00", "to": "07:00"},
  {"kind": "monitors", "profile": "Desk", "count": 2}
]
```

### Backup file

```json
{"format": "widget-manager-config", "version": 1, "settings": {"cell-size": "48"}}
```

## Network and privacy

| Service | Use | Data it receives |
|---|---|---|
| `api.open-meteo.com` | Weather forecast | City coordinates |
| `geocoding-api.open-meteo.com` | Turning the city into coordinates | City name |
| RSS or Atom feeds | News | None |
| `github.com` | Contributions | Configured username |
| Cover address | Player artwork | None |
| `raw.githubusercontent.com` | "Check for updates", only when clicked | None |

Requests time out after 15 seconds, do not accept more than 5 MB and only use HTTP or HTTPS. The cache lives in memory. News links only open if they are HTTP or HTTPS. If GNOME Weather is not installed, clicking the widget opens `yr.no` in the browser with the city coordinates.

## Installation script

| Command | What it does |
|---|---|
| `bash scripts/install.sh` | Copies the extension to `~/.local/share/gnome-shell/extensions/widget-manager@francisco`, compiles the schema and checks the optional components |
| `bash scripts/install.sh check` | Checks the optional components without changing anything |
| `bash scripts/install.sh deps` | Installs missing recommended packages with apt; asks for `sudo` and confirmation |
| `bash scripts/install.sh update` | Downloads the changes with `git pull --ff-only`, shows the new commits and reinstalls |
| `bash scripts/install.sh pack` | Creates the zip in `dist/` |
| `bash scripts/install.sh uninstall` | Disables and deletes the extension, keeping the settings |

- If it is already up to date, `update` does nothing. To reinstall anyway: `FORCE_REINSTALL=1 bash scripts/install.sh update`.
- Installing stores the clone path in the `repo-path` file of the installed extension, which the "Update" button uses.
- "Check for updates" compares the installed version with `version-name` on the `main` branch on GitHub.
- The **Dependencies** group in the preferences installs with `pkexec` and `apt-get`, enables the dock if it was disabled and opens GNOME Weather to add the city.

## Development

### Tests

```bash
npm test
npm run check
```

`npm test` runs the tests for `core/`, and `npm run check` parses every module and looks for unused imports. Node.js 21 or later is required, because Node.js 20 does not expand the test file pattern; the CI uses 22.

### Continuous integration

On every push to `main`, every `v*` tag and every pull request, GitHub Actions runs the tests, compiles the schema in strict mode, stores the zip as an artifact and tests it with `scripts/smokeTest.sh`: it installs it in a headless GNOME Shell with two monitors and one widget of each type. For a tag, it checks that it matches `version-name` and creates a draft release on GitHub, with the description generated by `scripts/releaseNotes.sh`.

### Testing in a nested session

```bash
# GNOME 49 and 50 (mutter-dev-bin package)
dbus-run-session gnome-shell --devkit --wayland

# GNOME 45 to 48
dbus-run-session -- gnome-shell --nested --wayland
```

Errors can be seen with `journalctl -f -o cat /usr/bin/gnome-shell | grep widget-manager`.

### Adding a widget

1. Create the class in `widgets/`, extending `BaseWidget`. The chosen style is in `this.variant`.
2. Register it in `widgets/index.js`.
3. Add its entry to `core/widgetCatalog.js`. The first style in `variants` is the default.
4. Draw one sketch per style in `core/previewSketches.js`; the tests fail if any is missing.
5. Translate the new texts.

Cairo drawings are in `shell/drawing.js` and their calculations in `core/widgetGraphics.js`.

### Translating

Texts are written in Spanish inside `_('...')`, or `` _`...` `` if they contain values. In module constants they are marked with `N_('...')` and translated when used. The English translation goes in `core/locales/en.js`; a test fails if any is missing.

For another language, create its dictionary in `core/locales/` and register it in `core/i18n.js`.

### Publishing a version

The steps are in the [README](README.en.md#-contributing-). If `version-name` is not raised, "Check for updates" does not detect the new version, although "Update" still downloads whatever is on `main`.

## Limitations and private APIs

These parts depend on internal details of GNOME or the dock, which may change in future versions:

| Part | Dependency |
|---|---|
| Widget layer | `Main.layoutManager._backgroundGroup`, the only layer between the wallpaper and the windows |
| Agenda | `_calendar._eventSource` in the date menu, which only has the month it shows loaded |
| Dock distance and icon | `#dashtodockContainer`, `#dash` and `.show-apps-icon` selectors |
| Islands next to the dock | Position of `#dash` and the strip reserved by the dock |
| GitHub contributions | HTML of the public calendar, which is not a documented API |

In addition to the [usage limitations](README.en.md#limitations):

- With the dock attached to the edge, the distance leaves an empty strip.
- A theme icon chosen for the launcher keeps its original colors.
- In free mode, a widget added from the preferences appears in the first gap on the grid and may cover another one; just move it.
- The solar calculation is accurate to a couple of minutes, and the moon phase to a few hours.
