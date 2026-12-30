# Changelog

All notable changes to TabulaPersonae will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [v1.24.0] - 2026-12-30

### Added
- **Email verification** — signing up sends an email to verify your address. Until it's verified, a notice above every page can send the email again or check whether it has been used, and the app checks again when you come back to it. Sharing a character, and creating, joining or sharing a campaign, wait until then; what an account already shares stays shared, and can still be unshared
- **Continue with Google** — sign in, or create an account, with Google in a popup window. On a new device the Terms of Use and Privacy Policy come first, and the sign-in page explains a blocked popup or an email address that already has a password account
- **Email links** — the links in the app's emails, to verify an address, reset a password, undo an email change or confirm a new address, open a page in the app that uses the link only once you confirm, and says what to do when a link has expired, has been used or couldn't be checked

### Changed
- Deleting an account that signs in only with Google confirms it with a Google sign-in instead of a password
- Imported characters, and this device's characters uploaded when you sign in, are no longer shared publicly until you share them
- **Privacy Policy** (effective December 28, 2026) — covers the name and profile picture Google provides when you sign in with Google, and the emails sent to verify your address

## [v1.23.0] - 2026-12-21

### Added
- **New logo** — the TabulaPersonae logo replaces the scroll icon on the Home page, the sign-in page and every loading screen, and is the app's favicon, home screen icon and link preview image. The app's name is set in the Eagle Lake typeface, which works offline and is credited in the Attribution dialog
- **Warm Light and Warm Dark themes** — User Settings offers two more themes, which show the Parchment and Dark brown backgrounds on every page. A character sheet or campaign with its own background still uses it
- **Logo gold** — a sheet color preset matching the logo's gold

### Changed
- Logo gold is the default sheet color, so characters and campaigns without a color of their own, and the pages outside them, use it instead of Blue
- The Home and sign-in pages, User Settings, Sheet Settings and Campaign Settings open with a large emblem (the logo, a scroll or a map) beside the page heading, which sits in the left margin on wide screens
- On the Home page, New Campaign and Join Campaign sit beside the Campaigns heading, and New Character (formerly Create New Character) beside the Characters heading
- Every text link, including those in formatted notes, is in the sheet color and underlined until hovered

### Fixed
- A character sheet, Tab Settings and User Settings no longer show the default tabs and settings for a moment before your own have loaded; they show a loading screen until then, as the sign-in page does until sign-in is known. Offline, they use this device's copy rather than waiting for a connection
- A new account saves its tab layout when it's created: the one made on this device before signing up, or the default
- Signing out no longer leaves on the device which sections of a sheet or campaign were expanded
- A campaign card's focus outline and hover highlight are no longer cut off at its edges

### Removed
- The Gold sheet color preset, which Logo gold replaces. Characters that used Gold now use Logo gold. A campaign that used Gold keeps its color as a custom color, shown as is in both themes

## [v1.22.0] - 2026-12-18

### Added
- **User Settings** — a page opened from the sidebar menu with your profile, the app's theme, your character sheet tabs and account deletion. The profile has a display name, pronouns and a Discord name, saved together; the theme can be Light, Dark or System
- **Sheet Settings** — each character has its own settings page, opened from the sidebar menu on its sheet, with its edition, sheet colors, public sharing and an export of the character
- **Deleting your account** — User Settings can delete your account after you enter your password and type DELETE. It deletes your characters, profile and settings and the campaigns you own, and removes you and your cards from the campaigns you joined. A wrong password, or a failure partway, leaves the account signed in so you can try again
- **Pronouns in campaigns** — your pronouns show beside your name in a campaign's Players module, and a player without an account can be given pronouns too

### Changed
- The sidebar menu has a Settings group with Sheet Settings, Campaign Settings and User Settings. The display name is no longer edited in the menu's account header, the Toggle Theme button and the Tab Settings link are gone, and its export always exports all characters
- **Privacy Policy** (effective December 18, 2026) — separates the personal information you provide from the content you create, and says you can delete your account from within the App, which permanently deletes both
- On the Home page, a campaign card's Hide and Delete buttons and a character card's Delete button show a border on hover, and their tap area no longer reaches past them onto the card

### Fixed
- A character that fails to load shows an error with a Reload button on its sheet and Sheet Settings page, instead of "Loading character..." that never ends
- Deleting an account tells you nothing was deleted when your password couldn't be checked, for example after losing the connection, rather than treating it as a wrong password
- A profile change made on another device is no longer undone in your campaigns by this device's out-of-date copy
- Full-size touch targets for the field of a sheet's share link and a campaign's invite and public links, the initiative tracker's Saved names toggle, and checkboxes with a short label, such as an NPC's Ally

## [v1.21.0] - 2026-12-15

### Added
- **Markdown editor** — every multi-line field (character notes, the campaign setting, NPCs, locations, groups and links, session notes, and the equipment, feature and spell forms) is now an editor that formats Markdown as it's written, hiding its markers on every line but the one being edited. A toolbar adds headings, bold, italic, strikethrough, lists, quotes, links, images and tables, with Ctrl/⌘+B, I and K as shortcuts
- **Session notes open for reading** — a session with notes shows them formatted, with a button on the notes' label line to switch to editing and back; an empty session still opens in the editor. On wide screens the notes sit beside the session's tags, and Ctrl/⌘+S saves straight away instead of opening the browser's Save Page dialog
- **Players without an account** — any member can add, edit and delete players who don't use the app (up to 20) in the Players module, each with a name and ways to reach them
- **Member contacts** — each member can list up to 10 ways to reach them, such as Discord or Email, in the Players module. Contacts and players without an account are never on a campaign's public page
- **Pronouns** — a character's basic info has a Pronouns field. Campaign character cards show the character's species and pronouns, copied from a linked character and kept up to date
- A character card typed in by hand has its own player name, for a player without an account. It isn't shown on the public page
- **Ally and Antagonist** — an NPC can be marked as either or both, shown as chips on its card
- **Sessions on entry cards** — NPC, location and group cards list the sessions that tag them, each linking to its notes
- **Recent Campaigns** — the sidebar menu lists the three campaigns you opened most recently, above Recent Characters. A campaign you leave, delete or can no longer open is dropped from it
- **Renaming a campaign** — a campaign's settings page has a Name section

### Changed
- NPC, location and group cards show their image across the top and lay out in up to three columns. Cards tagged in a session show the image as a strip on the left, or an icon when there is none
- Formatted Markdown is capped at a comfortable line length, and on wide screens a character's backstory flows into two columns, keeping headings with what follows them
- The "+ Add" chip for a session's tags reads "New…"

### Fixed
- Pressing Enter in a text field of a campaign's character, entry or player form no longer saves and closes the form before the rest is filled in
- Another player's change to a session now shows while you're reading it or changing its tags. It waits only while you're in the session's title, date or notes, and shows once you leave them

## [v1.20.0] - 2026-12-11

### Added
- **Terms of Use and Privacy Policy in the footer** — every page's footer now links to both. Once signed in, or using the app without an account, they open in a dialog so you stay on the page you were using; before then they go to the policy pages
- The footer says that TabulaPersonae is an independent project, not affiliated with or endorsed by Wizards of the Coast

### Changed
- **Terms of Use** (effective December 11, 2026) — say what "your content" covers and that you may only share content you have the right to share. They list what may not be created, linked to or shared, allow Mature content but not Explicit content, and forbid making Mature content available to minors. Content that breaks the Terms may be removed and the accounts responsible suspended or deleted, and content that appears to be illegal may be reported to the authorities
- **Privacy Policy** (effective December 11, 2026) — content may be checked by automated moderation tools, which may use AI or be run by a third party, and may be reviewed by a person. Information may be shared with the authorities when content appears to be illegal or the law requires it
- Questions about either policy, and requests to delete an account, now go through an issue on GitHub rather than an email address the policies didn't give
- The footer's copyright now reads 2025-2026

## [v1.19.0] - 2026-12-11

### Added
- **Campaigns** — signed-in players can create a campaign from the home page, where campaigns are listed above the characters, and invite others with a link and QR code. Anyone signed in with the link can join until it expires after 14 days; a member's visit then replaces it, and the owner can refresh it sooner. A campaign has up to 20 members and 40 character cards. Its settings page has the invite link, the members (the owner can remove players), the campaign's colors, a shared tab layout, and leaving or deleting the campaign. Each player can also hide a campaign from their own list
- **Campaign modules** — Setting, Links, NPCs, Locations and Groups, each card saved on its own so players editing different cards don't overwrite each other. A card whose link is an image shows it as a thumbnail, and links open in a new tab
- **Characters in a campaign** — a card is typed in or linked to one of the player's own characters. A linked card shows a copy of the character, refreshed whenever its owner opens the campaign, and links to the sheet and backstory while the character is shared. Deleting a character leaves its cards as typed-in ones. Player names come from members' display names
- **Initiative tracker** — rows sort by the number entered or move by dragging or the move buttons, are removed with a single click, and keep a number being typed while another player changes the tracker. Names added are kept to pick again, and Reset starts over with each player's character
- **Session notes** — collapsible notes that save as you type, tagged with NPCs, locations and groups, which are shown as cards in the session and can be added there. Notes can be searched by title, text and tags. Another player's change shows unless you're mid-edit, when the last save wins and the note says so
- **Party inventory** — a shared item list and coins, each item, field and coin saved on its own
- **Public campaign sharing** — a campaign's owner can turn on public sharing in its settings, which gives a read-only link and QR code that work without an account. The shared page shows the campaign's tabs and session notes, but not the Players module, players' names or the invite link. Turning sharing off or deleting the campaign takes the page down
- **Campaigns module on character sheets** — lists the campaigns the character plays in, with a link to each, and brings the character's cards in them up to date. On a shared character sheet it lists the shared campaigns the character plays in, linking to their public pages. New tab layouts have it beside the notes; existing ones can add it in Tab Settings
- **Display name** — an optional name other players see instead of your email, set at sign-up or changed from the sidebar menu's account header. A campaign link asks for one when joining without it
- Campaigns lock for editing while offline, and a module form left open shows "Reconnect to save" in place of Save
- A page that can't be shown, such as one never downloaded before going offline, says so with buttons to go back or reload, instead of staying blank
- Signing in from a campaign link, or any other page that asked for it, returns to that page

### Changed
- The app's default accent color is now the Blue sheet color preset rather than gray
- The sidebar's All Characters link is now Characters/Campaigns
- Shared character sheets and campaigns ask search engines not to index them
- The sign-up form marks its required fields, and the consent dialog no longer says the agreement is saved to the browser

## [v1.18.0] - 2026-12-06

### Added
- **Character portraits** — a character can link to a portrait image hosted elsewhere, shown round or square. It sits beside the appearance text in Background & Notes, takes the place of the scroll icon in the sheet's header and on shared sheets, and appears on the character's card on the home page
- **Highlight image** — a linked image can span the top of the Background & Notes card
- Image links must be https: any other link stops the save, from the unsaved-changes question too, which then leaves you in the form with the problem shown. An image that fails to load is left out, or the scroll icon is shown in its place, and is tried again when the device comes back online. Images are shown once saved rather than as the link is typed, and the host isn't told which sheet they're on

### Changed
- The checkboxes in the equipment form and the options of switches can be tapped anywhere on their label, which now gives them a touch target at least 44 pixels tall
- The AI chatbot import prompt leaves the image links out, since no paper sheet has them

## [v1.17.0] - 2026-12-05

### Added
- **Imported features that calculate** — PDF import now sets up the features it recognizes on a D&D Beyond sheet, where most used to come in as text only: Spellcasting or Pact Magic, Hit Points, Size, Speed, Creature Type, senses such as Darkvision, Ability Score Increase, and the Max HP bonus of Tough and Dwarven Toughness. A feature the sheet already lists gets the effect itself, so it no longer appears twice. An ability score increase is taken off the imported scores, since the sheet includes it and the app adds it again
- **Imported spells linked to their features** — a spell whose source on the PDF is a feature, such as Magic Initiate, is granted by that feature, with its free casts and whether it can also be cast with spell slots. A spell the sheet lists once for its free casts and once for its slots is imported as one spell
- **Limited uses from a PDF** — a feature whose text gives its uses per short or long rest, such as Lay On Hands, is imported with those uses and when they recharge

### Changed
- An Unarmed Strike on a PDF sheet is imported as a species trait used as an action, rather than as a weapon item. Its attack uses Strength or Dexterity, whichever gives the sheet's bonus, or a custom bonus if neither does. The AI chatbot import prompt asks for the same
- PDF import leaves out class features that are only a heading with no text, such as Proficiencies

### Fixed
- Spells on a PDF sheet are imported at the level they're listed under, where some came in at the wrong level
- A multiclass character's level is the total of its class levels when imported from a PDF, rather than the last class's level, and hit dice of the same size are added together
- Brackets in text imported from a PDF no longer have a backslash before them

## [v1.16.0] - 2026-12-04

### Added
- **Add menu in Actions** — each section's Add button now opens a menu to add a class feature, species trait, feat, spell or item, with its form already set to that kind of action. A spell starts prepared and an item starts equipped, so the new card shows up there at once. Other offers no spell, as no casting time puts one there. What you add is saved at once, even while the module is being edited
- **Features that spend another feature's uses** — a new Spends Uses Of setting lets a feature such as Conjure Undead spend the uses of another, such as Channel Divinity. Its action card shows the other feature's remaining uses and spends one on Use, and the Features tab names the feature it draws on
- **Triggers on reactions** — a feature used as a reaction, or a spell cast as one, can have a trigger, shown on its card and in the Actions module. The AI chatbot import prompt asks for it
- **Recent Characters** — the sidebar menu lists up to five recently saved characters for switching between sheets, and marks the page you're on
- **Saves without a DC** — a feature's Save DC can be None, for a save the character doesn't set the DC of, such as a creature's own. Its card shows the save with no DC
- The spell and equipment search fields have a clear button, and Escape clears them too
- Tables in Markdown text, such as notes and descriptions, have borders and a header row, and scroll sideways when they're too wide

### Changed
- **Custom actions are now features** — the separate custom attacks, bonus actions, reactions and other actions are gone. On existing characters each becomes a Class Feature used as an action of the same kind, keeping its uses, attack, save, damage and place in the card order
- PDF import turns weapon rows into equipped weapon items, with the ability, proficiency and magic bonuses taken back out of the sheet's totals since the app adds them itself. Totals it can't explain, such as from a fighting style, are kept in the item's highlights. A row for an attack cantrip fills in that spell's damage, and a row with a saving throw becomes a Class Feature
- The Prepared Spells feature type is now part of Spellcasting, so each level holds both the number of prepared spells and the spell slots, like a row of a class table. Existing Prepared Spells features become Spellcasting features and keep their numbers
- The Spells feature type is now called Granted Spells
- Equipment search now covers magic items too, and it and Currently Equipped move above the Magic Items list
- The spell form groups its fields into details, damage and gain, and At Higher Level follows the description
- Characters kept on this device are listed most recently saved first, as signed-in characters already were

### Fixed
- Modules, forms and dialogs fit a 320px-wide screen without scrolling sideways, with headers wrapping rather than pushing their buttons off screen
- Closing a dialog returns focus to the button that opened it
- Pressing Enter in a text field of the feature form no longer saves the feature and closes the form
- Action cards show the start of a description as formatted Markdown rather than its raw text
- An action type that doesn't fit beside the card's name wraps above it
- Clicking a use's icon on an action card no longer opens the card as well
- Links and code in Markdown text, and the AI chatbot prompt, have enough contrast to read in both themes
- Importing several characters at once, or signing in with characters saved on this device, keeps their order
- Going to another character while one is still loading no longer shows the first character at the second one's address

## [v1.15.0] - 2026-12-02

### Added
- **Advantage and disadvantage on attacks, initiative and saving throws** — features, spells and items can now give advantage or disadvantage on attack rolls (all of them, or only weapon, melee weapon, ranged weapon or spell attacks), initiative, all saving throws or a single ability's, as well as on skills. A weapon can also give it on its own attacks only. Initiative, saving throws, spell attack and the attacks on action cards show an A or D badge, with a tooltip naming each source. Any advantage and any disadvantage on the same roll cancel out, and the tooltip says so. An item gives it while equipped and, on these rolls, attuned if it requires attunement; it needn't be magic
- **Advantage/Disadvantage feature type** — gives advantage or disadvantage on chosen rolls and skills, by level tier
- **Advantage from spells in effect** — a spell with a duration or concentration can give advantage or disadvantage, which applies only while the spell is in effect
- **Features that last** — a feature used as an action can have a duration and need concentration, such as a Barbarian's Rage. Its action card gets a Use button that spends a use and puts it in effect, and an End button to stop it. While in effect it shows as a pill in the stats bar and gives any advantage or disadvantage set on it. Concentration is shared with spells, so starting one ends the other, and a rest ends the features whose duration it outlasts
- **Advantage and disadvantage added in combat** — Advantage and Disadvantage lists in the Combat Stats module take a reason, such as Help, and the skill or roll it applies to, or "Reminder only" for one the sheet applies to nothing. Each shows as a pill in the stats bar, and any rest clears them
- An action card's expanded view lists what gives its attack advantage or disadvantage, and what its own spell, feature or item gives advantage or disadvantage on
- The rest dialog lists the features and the combat advantage and disadvantage the rest will end
- The AI chatbot import prompt asks for the duration and concentration of features that last

### Changed
- The stats bar's pills for spells in effect show an A or D badge when the spell gives advantage or disadvantage
- In lists with a "+ Add" chip beside their label, the chip now follows the label instead of sitting at the far right
- A list's "Custom…" text field stays open when focus leaves it, and has a cancel button

### Fixed
- Editing a spell in effect so that two need concentration at once now ends all but one of them

## [v1.14.0] - 2026-12-01

### Added
- **Unsaved changes prompt** — switching tabs, taking a rest or starting a level up while a module on the tab has unsaved edits opens a dialog to Save Changes, Discard Changes or Cancel. Escape, the close button and clicking outside count as Cancel. Leaving the character sheet asks the same way, whether by a link, Configure tabs, browser Back or Forward, or Sign Out and Back to Login in the sidebar menu. Reloading, closing the tab or going to another site brings up the browser's own leave-page prompt. Text typed in a list's "+ Add" field but not yet added counts as an unsaved change, and Save Changes adds it

### Changed
- The Level Up button moves from beside the Level field to the Basic Info module's header, and shows in view mode as well as edit mode, since a level up is saved at once rather than with the form
- Import Character is offered in the sidebar menu on the character list only, not on a character sheet or Tab Settings

## [v1.13.0] - 2026-11-30

### Added
- **Calculated attack bonuses and save DCs for features and custom actions** — a feature or custom action can now make an attack roll, call for a saving throw, or both, taking its bonus or DC from the character's spell attack bonus or spell save DC, from an ability score plus proficiency, or from a custom value. The action card shows the calculated value with a tooltip naming its sources, and custom actions of any type can now attack or call for a save. In the feature and action editors, the attack roll, saving throw and uses/recharge fields are each grouped on a light tint
- **Import with an AI chatbot** — the Import dialog offers a Copy Chatbot Prompt button for handwritten or printed sheets: paste the prompt into a chatbot that accepts photos, attach photos of the sheet, and import the JSON file it gives back. A View prompt section shows the prompt for copying by hand, and opens on its own if the browser refuses to copy it
- Level Up lists the calculated attack bonuses and save DCs that change, and flags custom ones and highlights that mention a DC for updating by hand

### Changed
- A feature's or custom action's typed attack bonus and free-text Attack/Save field are replaced by the new attack roll and saving throw settings. On existing characters, a typed bonus becomes a custom attack bonus (a 0 is dropped), Attack/Save text naming an ability and a DC (e.g. "DC 13 DEX") becomes a saving throw with a custom DC, and any other text moves to Highlights
- The Actions module's Add Action, Add Bonus Action, Add Reaction and Add Other buttons now show only in edit mode. Actions added there are saved with the module's Save button, and Cancel discards them
- The Import dialog notes that PDF import is a best effort and may misread a sheet

### Fixed
- PDF import reads a weapon's attack field by what it holds: a modifier becomes a custom attack bonus, "DC 13 DEX" becomes a saving throw with a custom DC, and other text is kept in highlights. Before, every digit was read as a bonus, so "DC 13" became +13 and "1d20+5" became +1205
- Long hand-entered values in the Level Up dialog wrap instead of overflowing

## [v1.12.0] - 2026-11-26

### Added
- **Sidebar menu** — the header menu is replaced by a sidebar that slides in from the left, opened by a button at the same spot on every page: at the left of the stats bar on the character sheet, and floating in that position on the character list and Tab Settings. Its close button sits exactly over the menu button, so a second click in the same place closes it. It shows who is signed in and holds All Characters, Tab Settings, Import, Export, Toggle Theme and Sign Out. On a character sheet it also holds that character's Sheet Settings (edition, sheet color, background color) and Sheet Sharing. Tab Settings can now import and export characters from the menu too
- **Sheet background color** — a Background Color setting beside Sheet Color, with four presets (White, Parchment, Dark brown, Black), a custom color picker and a reset. Cards, popovers, wells and borders on the sheet take shades of the background, and a light or dark background switches the sheet to the matching theme while it's open without changing your saved theme. The Toggle Theme item is hidden on the sheet, where the background decides
- **Attribution** — an Attribution link in the footer opens a dialog with the Creative Commons attribution statements for the System Reference Documents 5.1 and 5.2.1
- The footer shows the app's version, linked to its release notes on GitHub

### Changed
- Sheet Settings is no longer a module on a tab; it's in the sidebar menu. Tab layouts that included it keep their other modules and tabs
- Sheet color presets now use a fixed shade for each of the light and dark themes, and each swatch shows the shade the current theme uses. A custom sheet color is used exactly as picked. Characters keep their saved colors
- The footer's "Source on GitHub" link is now "GitHub", and the footer wraps on narrow screens with full-size touch targets

### Fixed
- Reopening the menu while it was still closing no longer leaves a queued action, such as Sign Out, to run on a later, unrelated close
- Tab Settings waits for sign-in to finish before loading characters, and sends signed-out visitors to the sign-in page

## [v1.11.0] - 2026-11-23

### Added
- **Spells feature type** — a feature can now grant spells from the character's spell list, by level tier, either cast with spell slots (always prepared) or with a number of free casts per spell. Free casts recharge on the rest picked in the form, Long Rest by default, and are tracked on the feature card under each spell's name
- **Spells granted by magic items** — a magic item's new Granted Spells group names the spells that can be cast from it. An item with charges spends a set number of them per cast, never more than its Max Charges; one without charges casts its spells for free. Like the item's other modifiers, a grant applies only while the item is magic, equipped and, if it needs it, attuned
- **Choosing what pays for a cast** — a spell's action card offers a choice of a free cast from a feature or item, named with what's left (e.g. "Fey Touched (1/1)"), or a spell slot of the spell's level or higher. Free casts are picked before slots by default
- Spells show every feature and item that grants them as chips. Always-prepared spells lock their Known and Prepared checkboxes, with a tooltip naming the source, and don't count against the prepared-spell limit

### Changed
- The spell editor's Granted By and Free Cast fields are gone; grants are set on the feature or item instead. On existing characters, a free cast from an item moves onto that item as a cast that spends no charges. Other item links are dropped, and the spell is still cast with slots while prepared
- Feature types are listed alphabetically in the Feature Type menu. A new feature still starts as Custom
- Deleting a spell also removes it from the features and items that granted it, and a spell that can no longer be cast stops being in effect

## [v1.10.0] - 2026-11-19

### Added
- **Level Up** — a Level Up button beside the Level field in edit mode opens a dialog for raising the character's level, up to 20. It previews every calculated value that changes, lists the features gained, flags custom and hand-entered values that need updating by hand, and reminds you of Ability Score Improvement and spell choices. Hit points follow the Hit Points feature: nothing to enter for per-level HP, a New HP field for a single value, or a checked roll for each level gained when HP is rolled. Current HP rises by the Max HP gained, and the level up is saved at once
- **Spell slots from the Spellcasting feature** — the Spellcasting Ability feature type is now Spellcasting, and it gives the spell slots as well as the ability, as a table of slots by character level. The highest row the character has reached sets the totals. Edit Slots on the Spells tab opens that feature's form. Slots entered on an existing character become a row of a Spellcasting class feature from its current level on, with any Spellcasting Ability feature keeping its ability, and a PDF import's ability and slots become a Spellcasting feature too
- **Prepared Spells feature type** — gives how many spells the character can prepare, as a table by character level. The Spells tab shows "prepared / limit", with a tooltip naming each feature it comes from
- **Required features** — every character now has exactly one Hit Points, Ability Score Improvement, Creature Type and Size feature. They can't be deleted or change type, aren't offered in the Feature Type menu, and their dialog is titled by type (e.g. "Edit Hit Points"). Ability Score Improvement lists the levels the character gains one at, starting from 4, 8, 12, 16 and 19, and Creature Type is a new feature type. Existing characters get any they lack with starting values, without overwriting anything they already have; an extra feature of a required type is relabeled "<type> (legacy)" and keeps its effects
- **Custom feature type** — the default for a new feature, with a name, highlights and description and no mechanical effect. It replaces the empty "None" type, and features saved with no type become Custom
- **Proficiency Bonus uses scaling** — a feature's max uses can follow the character's proficiency bonus, including after a level up or with a custom bonus
- New characters start with Speed and Languages species traits, which can be edited or deleted like any other feature

### Changed
- New characters calculate their proficiency bonus and Max HP by default. Characters saved with a custom value keep it
- Changing the level in Character Information now moves current HP by the Max HP gained or lost, never dropping a conscious character to 0
- Importing a character, or exporting one, now brings a calculated Max HP up to date, as it already did for other calculated values

## [v1.9.0] - 2026-11-15

### Added
- **Required-field validation** — the action, equipment, feature and spell editors and the sign-in form now mark required fields with an asterisk. Saving with a field missing or invalid keeps the form open and shows a summary of the errors, which takes focus, and a message beneath each field that screen readers read with it; the Save button is never left silently disabled. Sign-in checks the email's format and the password's length before the Terms of Use dialog, and a password reset checks only the email. Adding or renaming a tab with a blank name now says why instead of doing nothing or quietly keeping the old name
- **Text areas that fit their text** — description and notes fields now grow and shrink with their text, including pasted text and text that rewraps when the window narrows, in place of a resize handle and an inner scrollbar. Long text scrolls the dialog or page instead, without the view jumping while you type
- **Numbered names for duplicate imports** — importing a character whose name is already taken (ignoring case and spacing) now names it "the Second", "the Third" and so on, continuing past the highest already in use, for JSON and PDF imports alike. The success message gives the final name
- A spell's At Higher Levels text is now shown on its action card, beneath the highlights, cut to two lines
- Each card on the character list is shown in that character's sheet color

### Changed
- In the action, equipment, feature and spell editors, the Save and Cancel buttons stay pinned to the bottom of the dialog while a long form scrolls beneath them
- The collapsed "More" list beneath each Actions section sits on a recessed shade, setting it apart from the main cards
- The hover highlight in the light theme is now a light gray rather than red, so text on it stays readable, and the whole of a character card is highlighted when hovered. Dividers in the dark theme are brighter
- Sheet Settings are stacked in a single column at every screen width

### Fixed
- The chevrons on collapsible sections now turn when a section is opened
- The Public Sharing settings are hidden when no one is signed in, since characters kept only on this device can't be shared
- The browser tab no longer keeps a character's name after leaving their sheet
- Icons beside long card titles no longer get squashed

## [v1.8.0] - 2026-11-10

### Added
- **Reorderable action cards** — in edit mode, the cards in each Actions section (Actions, Bonus Actions, Reactions, Other) can be put in any order and moved between the section and a collapsed "More" list beneath it, for cards you rarely use. Cards can be dragged, moved with "Move earlier"/"Move later" buttons, or moved from the menu on a card's drag handle (Move to start, Move to end, and moves to and from More), so dragging is never required. Focus stays with the moved card and each move is announced. The layout is saved per character; new cards go at the end of the section
- **Spells in effect** — casting a concentration spell or one with a duration now puts it in effect: its Cast button becomes an End button until it ends, and the stats bar shows a pill for each spell in effect (solid gold for concentration, outlined gold otherwise). Casting a new concentration spell ends the previous one. A rest ends the spells whose duration it outlasts, and the rest dialog lists them. A spell that is unprepared, forgotten or deleted is ended too. Cantrips that last get a Cast button that spends no slot
- **Upcasting** — any spell of 1st level or higher can now be cast with a higher slot, chosen from the slot levels the character has, so a warlock with only pact slots can cast lower-level spells. Spells can carry a Damage or Gain per Higher Level amount (e.g. "1d6"); casting with a higher slot scales the damage and gain badges, with the base and upcast amounts in their tooltip
- **Spell attack and save badges** — spell cards show the character's spell attack bonus and spell save DC as badges, each with a tooltip naming how it is calculated. A new "Has attack roll" checkbox in the spell editor marks spells that make an attack roll, independently of a saving throw, and the Attack/Save field offers the six saving throws
- **Action card details** — opening a card shows a detailed view: a spell's school, the item that grants it, free casts and the level it is cast at; a feature's level; an item's rarity, attunement and quantity. Each card's Edit button now opens the spell, feature or item's own editor. A new Highlights field in the spell, feature and item editors sets a short Markdown summary for the card face; without it the card shows the start of the description
- **Damage and gain on features and items** — a feature used as an action can now carry an attack bonus, a save, damage and a gain (such as healing or temporary HP), and a non-weapon item used as an action (Alchemist's Fire, a Potion of Healing) can carry damage and a gain, all shown as badges on its action card. Damage and gain can be marked as recurring, for effects that repeat each turn
- Cast buttons briefly show a wand after a cast and ignore further presses meanwhile, so a double tap spends only one slot; the cast is announced to screen readers
- Importing a PDF character sheet now reads a spell's SAVE/HIT column as its save or attack roll, and a duration such as "Concentration, up to 10 minutes" as a concentration spell lasting "up to 10 minutes"

### Changed
- Action cards are laid out in a grid, two to a row on phones and four on wider screens
- Spell Save DC and Spell Attack Bonus are now edited in the Spells module, which gains a Spell List heading with Add Spell beside it, instead of in the Actions module
- A spell save picked from the Attack/Save field uses the character's own spell save DC; text typed into it by hand or imported is shown as written
- The Concentration chip on a spell card is now a label rather than a toggle, and a spell's duration is shown as stored, cut short with an ellipsis when it doesn't fit
- Tab Settings rows can be moved with up/down buttons or from the drag handle's menu as well as by dragging; on phones the menu is the way to move a row
- Dropdown lists now stay on screen: when there isn't room below the field they open above it, and near the right edge they line up with the field's right edge. Opening one no longer scrolls the page
- Menus, popovers, tooltips and dialogs now take on the character's sheet color

### Fixed
- An equipped weapon that is also used as an action now shows as a single card that tracks its charges, instead of appearing twice
- Weapons that aren't equipped no longer show action cards, whatever their action type

## [v1.7.0] - 2026-11-07

### Added
- **+X weapons** — a magic weapon can now carry an Attack & Damage Bonus (e.g. 1 for a +1 longsword), set in the item editor's magic item section. It is added to the weapon's attack roll and damage on the Actions tab while the item's magic bonuses are active — that is, once attuned if it requires attunement — and is listed as "Atk & Dmg +1" in the inventory. The bonus is offered for weapons only, and changing an item's type away from Weapon removes it
- **Weapon attack breakdowns** — an equipped weapon's attack bonus and damage on the Actions tab now have tooltips that name each source, e.g. "+3 (Dexterity) + 1 (Weapon Bonus) + 2 (Prof)" and "1d8 + 3 (Dexterity) + 1 (Weapon Bonus)". A finesse weapon names the ability it actually uses. Attacks and damage entered by hand get no tooltip

### Changed
- In the item editor, the "AC & Initiative Bonus" group is now "Combat Bonuses" and also holds a weapon's Attack & Damage Bonus
- In the item and spell editors, the Save and Cancel buttons now sit at the right, with Cancel first and the save button last
- Values with a breakdown tooltip are now announced by screen readers with what they are, not just the number or letter shown: for example "Stealth +5", "Dexterity saving throw +4", "Spell Hit +5, Spell Save DC 13", "Damage 1d8+3 slashing", "Ritual" or "Advantage" rather than a bare "+5" or "R". The whole "Attack: +5 to hit" line of a weapon attack is the tooltip target, so it is read in full
- The spell Hit/DC tooltip in the stats bar now uses the same breakdown as the Actions tab, naming the spellcasting ability, e.g. "+3 (Intelligence) + 2 (Prof)"

### Fixed
- When a custom Spell Attack Bonus or Spell Save DC is set, the stats bar's tooltip now shows "Custom" for it instead of a calculated breakdown that did not add up to the value shown

## [v1.6.3] - 2026-11-06

### Added
- **Accessibility contrast audit** — the rendered app is now checked in the browser for WCAG AA contrast, in both the light and dark themes: text and placeholders against 4.5:1, and form control boundaries, icon-only buttons, color swatches and their selection ring against 3:1. It covers every character sheet tab in view and edit mode, every modal and editor, the sign-in, character list, Tab Settings and shared-character pages, each preset sheet color on every tab, and controls while hovered; the stats bar is also checked to stay solid under the system's increased-contrast setting and to visibly frost what scrolls behind it. Unit tests check every pairing of the theme's color tokens against the same ratios. Alongside it, new audits check that every control shows a visible focus outline from the keyboard and that touch targets are at least 44px, including on a phone-sized touch screen. The contrast, focus and touch-target fixes under Changed below are what these audits found
- **Broader test coverage** — end-to-end tests now run the real Firebase SDK against the Firebase Local Emulator Suite under a `demo-` project, so signed-in flows and `firestore.rules` are exercised as in production without reaching a real Firebase project; any request to a live Firebase host fails the test. New end-to-end suites cover sign-in and sign-up, the character list, editing every module, saving across modules, import and export, migrating legacy characters, short and long rests, public sharing, sign-out, cloud sync and theme persistence, and the core flows also run on a phone-sized touch screen. Visual regression baselines now cover every modal and its variants and every popup in its open state, in both themes in Chromium and Firefox, and each of them also gets an accessibility scan. Unit coverage stands at 98.7% of lines and 93.7% of branches
- **Exhaustion levels** — Exhaustion is now tracked as a level from 1 to 6 rather than as an on/off condition. Choosing it from Add Condition starts it at level 1, a stepper beside the conditions sets the level, and the effects of that level under the character's edition are listed beneath it (the 2014 cumulative table, or the 2024 rule of −2 to d20 Tests and −5 ft Speed per level). The stats bar shows it as "Exhaustion 2" and so on. A long rest now removes one level instead of clearing Exhaustion entirely. Characters saved with the Exhaustion condition are given level 1
- Available pips in usage trackers are now marked with an icon — a sparkle for feature charges, a wand for spell slots, a backpack for item uses and dice for hit dice — so used and available pips can be told apart without relying on color

### Changed
- **Size is now set only as a Species Trait** — the Size field and its custom override were removed from Combat Stats; size is granted by a "Size" Species Trait on the Features tab, like every other grant. A size entered by hand on an existing character is carried over as a "Size" Species Trait when the character loads, unless a feature already grants a size or the stored value is the old "Medium" default, which every character was saved with whether or not anyone chose it. Importing a PDF character sheet turns its Size into a "Size" Species Trait too
- A character's sheet color is now shown in a shade that stays readable against the light and dark themes, keeping its hue; the color you picked is still what is saved. The selected swatch is outlined in a theme color, and the pipette on the custom swatch stays visible on any color
- Every control now shows a visible focus outline when reached with the keyboard, including checkboxes and the edit-mode switches
- Form field borders, the focus outline, error messages in the dark theme, the Save button in edit mode and the sign-in success message now meet WCAG AA contrast, and the tinted panel backgrounds that lowered text contrast were removed. With the system's increased-contrast setting on, the stats bar has a solid background
- More controls now have a touch target of at least 44px: the sign-in form's fields, tabs, buttons and links, menu and dropdown options, the Tab Settings rename field and its buttons, and the details button on action cards. A menu taller than the space available now scrolls
- The signed-in account (or "Not Logged In") is now shown at the top of the header menu instead of beside the menu button
- Buttons and controls that repeat down a list are now named for what they act on, so screen readers can tell them apart: Cast and Upcast name the spell, Edit and Delete name the spell, Toggle attuned names the item, and the Tab Settings drag, rename and expand controls name their tab or module. The Short Rest/Long Rest choice, the Heroic Inspiration toggle and the sheet color swatches announce whether they are selected, and the details popover on an action card is named for it
- Read-only usage trackers on a shared sheet announce each pip as, for example, "Charge spent" or "Charge available" rather than as instructions to click

### Fixed
- Saving one section of the sheet no longer undoes changes made elsewhere while it was being edited — by another section's save, a rest, or controls that save straight away such as conditions and death saves. Only the fields changed in the section's form are saved
- Short and long rests now restore the uses of custom actions in the Other section
- Opening the upcast picker for a spell listed under both Bonus Actions and Reactions now opens it only in the section clicked
- Notifications are announced by screen readers exactly once, and failures are announced straight away; the notifications area can be reached by landmark navigation
- The Spell School and Casting Time fields in the spell editor, and the Type and Damage Type fields in the action editor, are now connected to their labels
- The Terms of Use consent dialog can be scrolled on a short screen, so its buttons are always reachable

## [v1.6.2] - 2026-10-12

### Added
- **Two-click confirmation for deleting and removing** — deleting a character, tab, feature, spell, equipment item or custom action, and removing a module from a tab or a level tier from a feature, now takes two clicks: the first turns the button red and reads "Confirm Delete" (or "Confirm Remove"), the second carries it out. The button reverts on its own after a few seconds, on Escape, or when you click elsewhere. This replaces the browser pop-up previously used for deleting a character, and adds a guard to the others, which had none
- **Tap-to-pin tooltips** — tapping or clicking a calculated value, granted tag or other tooltip target now pins its tooltip open, so it can be read on a touch screen and its text selected; a second tap, a tap elsewhere, or Escape closes it
- Animations and transitions are reduced to near-instant when the device is set to reduce motion
- Moving between pages now moves keyboard and screen reader focus to the new page's content
- Equipment quantity can be adjusted with −/+ buttons directly in the inventory list

### Changed
- Buttons, checkboxes, steppers, chips and other controls now have a touch target of at least 44×44px, without changing how large they look
- The collapsible Ability Score groups in the feature editor now look and behave like the groups in the item editor: each header is a full-width row at least 44px tall
- Tags and pills across the sheet (conditions, proficiencies, spell levels, item and feature attributes) now share one chip style, and every editable list of them — conditions, condition immunities, languages, proficiencies, resistances, skill advantage/disadvantage — works the same way: click a chip to remove it, and add through a single "+ Add" chip
- Skill proficiency and expertise are toggled with "Prof" and "Exp" chips instead of checkboxes when editing Skills & Proficiencies
- The Inspiration checkbox in the Basic Info header was removed; the toggle beside the character's name is now the only one
- The offline/sync indicator is now a button, so it can be reached and expanded from the keyboard and announces whether it is expanded
- An open menu no longer locks the page behind it: the page can still be scrolled, and clicking anywhere else closes the menu
- "Import Successful" now appears once the imported characters have actually been saved, rather than as soon as the file is read, so it is never followed by "Import not saved". The imported character still opens straight away
- With the app open in several tabs while signed in, every tab now works offline and shares the same offline data; previously only the first tab opened did
- Damage resistances, immunities and vulnerabilities in Skills & Proficiencies are now picked from the standard damage types, with a "Custom…" entry in the same menu for anything else (e.g. "Nonmagical Bludgeoning"). Entries saved earlier in a different case ("fire") are tidied to the standard spelling when the character loads, and duplicates that differed only by case are merged

### Fixed
- Clearing a value on a cloud-synced character (such as the sheet color) now stays cleared; previously the old value could remain in the cloud copy and come back
- Clicking an open dropdown's button a second time now closes it, instead of closing and immediately reopening it
- Switching straight from one character to another no longer carries anything across: each character keeps its own collapsed and expanded sections in Actions, Features and Spells, and edits left unsaved in Actions or Combat Stats are dropped instead of being applied to the next character
- Importing a D&D Beyond PDF whose Heroic Inspiration box is set to "Off" no longer imports the character as inspired
- If cloud sync cannot start (for example, because its configuration is missing), the app now opens signed out and works from on-device storage instead of failing to start; trying to sign in reports the problem
- The icon beside "Toggle Theme" now updates when the theme changes while the menu is open
- A save that fails is now reported with an error message instead of passing silently — this covers edits on the character sheet, new characters, imported characters and deleting a character. A character that could not be deleted reappears in the list
- Signing out now removes all of your data from the device, including the offline copy of your characters kept for use without a connection; previously that copy, and some per-character settings, stayed behind. If you have changes that have not synced yet, you are warned that they will be lost before anything is removed, including changes made in another open tab and a tab layout that could not be uploaded to your account. Other open tabs are signed out with it and reload. If the offline copy cannot be removed, nothing else is removed either and you stay signed in
- Importing a file with several characters while using the app without an account now keeps all of them; previously only the last one was saved and the app could open a "not found" page
- Signing in no longer discards characters created without an account when they cannot be added to it: they stay on the device, you are told how many, and they are tried again the next time the app loads
- Signing in no longer waits for characters created without an account to finish uploading, so the app is not left on its loading screen when the cloud cannot be reached
- Importing a character from the character sheet while offline now opens it straight away instead of appearing to do nothing
- An open suggestion list (such as Class or Species) is now announced correctly by screen readers: the field points to its list, and the list has a name
- Dropdown selects (Alignment, Item Type, Rarity, Feature Type and the rest) are now announced as a labelled choice with a named list of options, and the highlighted option is announced while moving through it with the arrow keys. Several that had no label of their own (Alignment, spell Level, Item Type, Attack Using, Armor Type, Rarity and an item's Recharge On) are now connected to the label shown beside them
- In the item editor, a weapon's Damage Type field and a shield's fixed AC Bonus are now connected to the labels shown beside them, so screen readers announce what each one is
- While a menu such as Add Condition or the header menu is open, the rest of the page is no longer hidden from screen readers while still being reachable with Tab
- Section headers in Actions, Spells and Features, and module rows in Tab Settings, keep readable text while the pointer is over them in the light theme

## [v1.6.1] - 2026-10-08

### Added
- **Skill advantage/disadvantage** — equipped items and granting features can now give advantage or disadvantage on specific skills, with a manual per-skill override; tooltips name the granting item or feature, matching the existing pattern for other calculated stats
- **Equipment "Used As Action"** — an item can be marked as usable via an Action, Bonus Action, Reaction, or Other, surfacing it alongside spells and features in the Actions tab
- **Independent charges and quantity-consumed tracking on equipment** — a magic item's rechargeable charges (spent/max, reset by short or long rest) and a consumable's per-use quantity deduction are now tracked separately, so a single item can have both (e.g. a magic potion that is both consumed by quantity and recharges on a long rest)
- **Per-level max uses for features** — a feature's use limit can scale with character level (e.g. "2 uses per level") instead of only a flat number
- Feature cards now show level, type, range, and recharge badges
- Ctrl+S (or Cmd+S) while editing a sheet section now saves and stays in edit mode; Enter saves and exits
- `Select` supports full keyboard navigation (arrow keys to highlight, Enter to select, Escape/Tab to close)

### Changed
- Exporting a character (or all characters) to JSON now refreshes calculated fields first, so an export always reflects current values instead of potentially-stale ones
- Equipment's magic-item modal was extracted into its own component with reusable modifier-group sections, for easier maintenance

### Fixed
- Ctrl+S (or Cmd+S) no longer silently does nothing when Caps Lock is on or Shift is held
- A magic item's description in the Magic Items list no longer expands the card to show the full text — long descriptions clip back to a single line as intended
- Two equipment form fields ("Uses Spent" and "Quantity Consumed") no longer collide when both are visible on the same item

## [v1.6.0] - 2026-08-11

### Added
- **Features can now grant almost anything** — a Class Feature, Species Trait, Feat, or the new Background Feature can grant spellcasting ability, hit dice/hit points (flat, per-level, or rolled), saving throw and skill proficiencies (including expertise), other proficiencies, size, walking/fly/swim/climb/burrow speed, senses (darkvision/blindsight/tremorsense/truesight), damage resistances/immunities/vulnerabilities, condition immunities, languages, carrying capacity (bonus or multiplier), ability score bonuses/floors/caps/base max, and a per-level Max HP bonus — all editable from the Features tab, with each grant showing which feature(s) it came from as a tooltip everywhere it's used
- **Background Features** — a new "Background" feature kind alongside Class Features, Species Traits, and Feats, with its own tab section and recharge-on-rest support
- **Level-tiered feature effects** — a feature can define effects at multiple character levels (e.g. a trait that improves at level 5 and again at level 11); every tier at or below the character's current level applies, so nothing needs to be re-entered as the character levels up
- **Calculated size and movement speeds** — size and walking/fly/swim/climb/burrow speed each get their own calculated-vs-custom toggle and tooltip, matching the existing pattern for AC/initiative/passive scores, with values now sourced from granting features and equipment instead of being freeform fields
- **Calculated Max HP** — Max HP is now derived from the character's Hit Points feature (flat, per-level, or rolled value per level) plus Constitution modifier per level and any Max HP Bonus features, with a manual-override toggle and a full breakdown tooltip
- Every new character starts with a default "Hit Points" Class Feature (d8 hit die) so Max HP and hit-dice spending work out of the box; the Rest modal's "spend Hit Dice" option now only appears once a character actually has a Hit Points feature
- **Legacy character migration** — characters saved before this system existed have their old `spellcastingAbility`/`hitDice` fields, and their stored speed/size/senses/AC values, converted into equivalent Features and calculated/custom flags, so nothing changes on screen for existing characters after upgrading

### Changed
- Ability scores module: saving throw proficiency and ability score max are now influenced by granting features, not just manually toggled per character; effective ability score max reflects any feature-granted base max
- Skills & Proficiencies module: saving throw and skill proficiency (including expertise) now factor in feature grants, not just the character's own checkboxes; granted-tag tooltips now name the specific granting feature or item instead of a generic "Granted by an equipped item" label
- Calculated-value tooltips across ability scores, saving throws, skills, spellcasting, and carrying capacity now consistently show each contributing term (base, proficiency, expertise, item, feature) instead of an ad hoc mix of formats
- Character class selection on the Basic Info tab no longer auto-fills a spellcasting ability — spellcasting ability is now granted exclusively through a Feature, matching how every other feature-granted stat works
- `NumericInput` only commits a value on blur/Enter if the user actually typed in the field, so legacy data that predates a since-lowered max no longer gets silently clamped by an incidental blur
- `Select` supports a `disabled` state; its dropdown now scrolls instead of clipping when it has more options than fit on screen
- New `CalculatedValueSelect` component extends the calculated/custom pattern to dropdown-style fields (used for Size and Spellcasting Ability)

## [v1.5.0] - 2026-07-28

### Added
- **Magic items** — equipment can now be flagged as magic with a rarity (common through artifact), an optional attunement requirement, and a set of modifiers (AC, initiative, ability scores with floor/cap, saving throws, resistances/immunities/vulnerabilities, condition immunities, senses, movement speeds, carrying capacity, languages, and proficiencies); modifiers from equipped (and attuned, where required) items are automatically totaled into every relevant calculated stat
- **Attunement tracking** — a configurable attunement limit (defaults to 3) with a live attuned-item count and an over-limit warning
- **Senses, resistances, and immunities on the sheet** — Skills & Proficiencies now shows darkvision/blindsight/tremorsense/truesight, damage resistances/immunities/vulnerabilities, condition immunities, and languages/proficiencies, each combining a character's own values with any granted by equipped items
- **Item-granted spells** — spells can be linked to the magic item that grants them, with an optional "Free Cast" flag for casts that don't consume a spell slot
- **Equipment recharge on rest** — items with a `rechargeOn` field now reset alongside features on short/long rest, matching existing feature-recharge behavior
- **Live AC and HP on the character list** — the Home screen now shows each character's calculated AC (accounting for equipped armor and item bonuses) and effective max HP instead of the stored raw values
- **Import reconciliation** — JSON and PDF imports now infer whether each calculated stat (AC, initiative, passive scores, spell DC/attack/modifier, carrying capacity, attunement limit) should be treated as calculated or manually overridden, by comparing the imported value against what the app would currently calculate
- **Legacy character migration** — characters saved before calculated-AC support existed are migrated to keep their stored armor class instead of silently switching to the calculated value

### Changed
- Ability score, saving throw, spell DC/attack/modifier, and carrying-capacity calculations now factor in active magic item modifiers everywhere they're used (ability scores module, actions, combat stats, rest modal, stats bar)
- `Checkbox` component gained `label`/`labelClass`/`containerClass` props so a clickable label can be rendered as a proper sibling of the control instead of by wrapping it in a native `<label>`, fixing a double-toggle bug where a real click on the visible checkbox square silently canceled itself out
- Removed the unused `magicItems` field from the `Character` type — magic items are now regular equipment entries with `magic: true`

## [v1.4.0] - 2026-07-24

### Added
- **Markdown rendering** — character notes, description fields (appearance, personality, ideals, bonds, flaws, backstory, allies, treasure), and action/spell descriptions now render as sanitized Markdown (`marked` + `dompurify`) instead of plain pre-wrapped text
- **Calculated stats with manual override** — initiative, proficiency bonus, armor class, passive perception, passive insight, passive investigation, spell save DC, spell attack bonus, and spell modifier are now auto-derived from character data, each with a per-field toggle to switch to a manual/custom value; new `CalculatedValue` component and `useCalculatedValue` hook back this behavior
- **Hover tooltips** explaining how each calculated stat is derived, shown on ability scores, combat stats, and skills/proficiencies
- **Temporary max HP** — hit points now support a `temporaryMaximum` bonus; rest logic uses a new `getEffectiveMaxHp` helper so healing and long rest correctly cap at the boosted maximum
- Optional badge label on `ActionCard` — spell cards now derive their badge (Cantrip, 1st, 2nd, ...) from spell level automatically instead of requiring a passed-in label

### Changed
- Renamed all sheet section components to "module" terminology (`ActionsSection` → `ActionsModule`, `EditableSection` → `EditableModule`, `CombatStats` → `CombatStatsModule`, etc.) to align naming with the module registry introduced in 1.2.0; no functional/UI changes from the rename itself
- `Tooltip` component gained `triggerClass` and `triggerFocusable` props to support keyboard-accessible tooltip triggers on calculated stat values

## [v1.3.0] - 2026-07-21

### Added
- **Public character sharing** — owners can toggle "Share publicly" in Sheet Settings to generate a shareable `/share/:id` URL and QR code; the link works without an account
- **Read-only mode** — a `ReadOnlyContext` propagated through every sheet component suppresses all edit controls, save buttons, and settings panels when a character is viewed publicly; a "Read-only" badge appears in the public header
- **`/share/:id` route** — `PublicCharacterSheet` page loads character data, respects the `?tab=<id>` query parameter for deep-linking to a specific tab, and updates the browser title to the character name
- **Offline support for public shares** — `getPublicCharacterFromFirebase` falls back to `getDocFromCache` when the device has no network
- **QR code generation** — share panel generates a QR code image for the share URL via the `qrcode` library
- New `isPublic` field on the `Character` type
- Updated Firestore rules: unauthenticated `get` is now allowed on characters where `isPublic == true`; `list` remains auth-gated
- Unit tests for all components updated to exercise read-only rendering paths
- Visual regression snapshots for the public share page across Chromium and Firefox in light/dark themes and all tabs (default, character, combat, features, inventory, spells)

## [v1.2.0] - 2026-07-20

### Added
- **Tab Settings page** — CRUD UI for creating, renaming, reordering, and deleting character sheet tabs; accessible via the gear icon on the character sheet
- **Dynamic tab system** — character sheet tabs are now user-configurable; each tab holds a custom selection of content modules (Actions, Combat Stats, Spells, etc.)
- **Module registry** — central `MODULE_REGISTRY` maps all 10 sheet modules to labels, descriptions, and render functions; tabs reference modules by stable ID
- **Drag-and-drop module ordering** — modules within a tab can be reordered via drag handles using `@thisbeyond/solid-dnd`
- **Tab config persistence** — tab layout saved to Firestore (`userSettings/{userId}`) for signed-in users; localStorage fallback for guests; offline reads use Firestore cache
- **Tab config validation** — runtime schema guard (`isValidTabConfig`) rejects corrupt or outdated Firestore data before it can affect the UI
- New Firestore security rules for the `userSettings` collection (owner-only read/write)
- Integration and unit tests for `TabConfigProvider`, `TabSettings` page, and Firebase persistence helpers
- Visual regression snapshots for the Tab Settings page in light and dark themes (Chromium + Firefox)

## [v1.1.0] - 2026-07-19

### Added
- End-to-end test suite (Playwright) covering tab navigation, HP quick-adjust, death saves, conditions, and axe-core accessibility checks across all tabs
- Performance tests for character load and interaction timing
- Vitest benchmarks for `character-utils` functions
- `NumericInput` now commits the in-progress value on Enter key press

### Changed
- Action and feature use counters now display **remaining** uses instead of uses spent; the label has been updated from "Current Uses" to "Uses Spent" in the edit dialog to reflect the stored value
- HP display logic extracted from `CombatStats` into a dedicated `useHpDisplay` hook
- `createMemo` adopted throughout `ActionsSection`, `SpellsSection`, `FeaturesSection`, and `CombatStats` to avoid redundant reactive recomputation; feature-by-kind filtering consolidated into a single memo pass; spell-by-level lookup converted to a `Map`-backed memo

### Fixed
- Spell slot reactive accessors now receive a getter function instead of a plain object, ensuring reactivity is tracked correctly when spell slots change
- Dark-theme visual snapshots regenerated to reflect HP bar geometry updates

## [v1.0.0] - 2026-05-28

Initial release of TabulaPersonae, a D&D 5e/5.5e character sheet web app.

### Added

#### Character Management
- Create, edit, and delete multiple characters per account
- Character list home screen with quick navigation to any character
- Cloud sync via Firebase Firestore when signed in; localStorage fallback for offline/guest use
- Offline indicator with graceful cache retrieval when network is unavailable

#### Authentication
- Firebase Auth with email/password sign-in
- Guest/skip mode — full functionality without an account (data stored locally)
- Privacy policy and terms of use pages

#### Character Sheet — Core Stats
- Ability scores (STR/DEX/CON/INT/WIS/CHA) with modifier calculation
- Saving throws and skill proficiencies with proficiency bonus
- Passive perception, senses, and languages
- Inspiration toggle
- Armor class (including derived AC from equipped armor), initiative, and speed
- Hit points with current/max/temp tracking and an HP progress bar
- Hit dice tracking
- Death saving throw tracker using pip UI

#### Character Sheet — Actions & Spells
- Actions, bonus actions, reactions, and other action types with collapsible sections
- Weapon attacks with hit/damage calculation derived from equipped weapons
- Spell slots tracker with per-level pip UI
- Spellcasting stat, spell save DC, and spell attack modifier display
- Spell list with casting time, range, duration, components, and description
- Spell detail popover
- Short and long rest modal with HP and spell slot recovery

#### Character Sheet — Equipment & Features
- Equipment inventory with weight and currency tracking
- Weapon stats (damage, damage type, properties) and armor stats (base AC, type)
- Proficiencies: weapons, armor, tools, and languages
- Features and traits with action fields and uses tracking
- Custom abilities

#### Character Sheet — Notes
- Freeform character notes section
- Background and personality fields

#### Import / Export
- Accessible from the hamburger menu on the character list and character sheet pages
- Context-aware export: exports all characters from the All Characters page, or the current character from the character sheet
- JSON round-trip export and import for full character data
- PDF import parser for D&D Beyond–style character sheet PDFs (5e 2024 edition)
- Casting time normalization for imported spells

#### UI & Experience
- Tabbed sheet layout (Combat, Spells, Features, Inventory, Character)
- Collapsible sections with state persisted to localStorage
- Dark mode with system-aware theme toggle and manual override
- Responsive layout with mobile tab flow
- Toast notifications

#### Developer
- Unit tests with Vitest and @solidjs/testing-library
- Visual regression tests with Playwright across Chromium and Firefox
- ESLint and TypeScript strict mode
- PWA manifest with maskable icons
