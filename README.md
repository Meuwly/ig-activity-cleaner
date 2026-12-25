# ig-activity-cleaner

![Instagram Activity Cleaner: unlike everything, delete comments, unsend messages and delete a chat](assets/banner.jpg)

A browser extension (Chrome, Brave, Edge) and Tampermonkey userscript to clean up your Instagram activity from the browser:

- **Unlike everything** (posts and reels)
- **Delete all your comments**
- **Delete all your archived stories**
- **Unsend your direct messages** in a conversation
- **Delete a chat on your side**

One script, one menu. Everything runs in your own Instagram session, on the official "Your activity" page. No server, no hidden API, and your password is never requested.

---

## Preview

![Instagram Activity Cleaner menus: likes, comments, unsend and delete chat](assets/preview.png)

## Features

- Automatic selection and deletion, in batches of 20 (likes and comments)
- Automatically confirms Instagram's dialog
- Random pause between batches (or between messages for Unsend), adjustable right from the panel
- Pause setting saved across page reloads
- Auto-reloads the page to keep going until the last item
- Start / Stop button and live counter
- Tabs to switch between modes on each page
- Built-in safety: never clicks anything containing "Report", "Block" or "Restrict" (FR + EN), and stops immediately if it meets one
- Works with Instagram in English or French
- Clean floating menu, draggable and collapsible
- Menu available in English and French (switch anytime, choice is saved)
- Console logs (`[IG Cleaner]`) to see where things get stuck

## Script

`instagram-activity-cleaner.user.js` handles everything, and the extension runs the same code. The menu only shows up on the pages below.

| Tab | What it does | Page |
|---|---|---|
| ♥ Likes | Removes all your likes | `instagram.com/your_activity/interactions/likes` |
| 💬 Comments | Deletes all your comments | `instagram.com/your_activity/interactions/comments` |
| 🕒 Stories | Deletes all the stories in your archive | `instagram.com/archive/stories` |
| ↩ Unsend | Unsends **your** messages in the open chat, for both sides | Any chat: `instagram.com/direct/t/…` |
| 🗑 Delete chat | Deletes the whole chat **on your side only** | Any chat: `instagram.com/direct/t/…` |

> **About the other person's messages:** Instagram does not let anyone delete someone else's messages on their side. "Delete chat" only removes the conversation from *your* inbox. The other person keeps everything.

### How archived stories are deleted

The script opens the first story of your archive, pauses it, opens its menu, clicks **Delete** and confirms. It then comes back to the archive and starts again until it is empty.

- **Deleted stories also disappear from your highlights**, and stories that are still live are deleted too. The script asks for confirmation before starting.
- A story is only counted once Instagram has really deleted it. If Instagram refuses, the script waits (2, 5, then 10 minutes) and stops if it is still refused.
- Instagram may keep deleted stories in **Recently deleted** for up to 30 days, then erases them by itself.

> **About "Recently deleted":** the script does not empty this folder, because no page for it was found on Instagram's website. To empty it right away, use the mobile app.

### How Unsend stays safe

The script starts from the newest message and moves up to the very beginning of the chat. It only targets **your** messages, one at a time: it opens the **More** menu, clicks **Unsend**, confirms, then waits until the message is really gone.

- It only clicks a confirmation button that is red. If it doesn't recognize a button, it stops.
- After 3 messages in a row that Instagram refuses to delete, it waits (2, 5, then 10 minutes), reloads the page and resumes by itself. If it is still refused, it stops.
- If it can't reach the start of the chat, it reloads the page and checks again before saying it's done.
- It pauses when the tab is hidden, and continues when you come back.
- While it runs, the page is locked to avoid accidental clicks. Click **Stop** or press **Esc** to stop.

## Installation

Pick **one** of the two. If both are installed, only one menu is shown.

### Browser extension (Chrome, Brave, Edge)

1. **[Download ig-activity-cleaner.zip](https://github.com/Meuwly/ig-activity-cleaner/raw/HEAD/ig-activity-cleaner.zip)**
2. Open `chrome://extensions` (`brave://extensions` on Brave, `edge://extensions` on Edge) and turn on **Developer mode**.
3. Drag the zip file onto that page.
4. Reload Instagram. The toolbar icon opens your likes, comments, archived stories and messages.

**If dragging doesn't work:** unzip the file into a folder you will keep, click **Load unpacked** and select that folder (the one that contains `manifest.json`).

To update, remove the extension and install the new zip.

The extension only runs on `www.instagram.com` and asks for no other permission.

### Tampermonkey userscript

1. Install the [Tampermonkey](https://www.tampermonkey.net/) extension (Chrome, Brave, Edge, Firefox…).
2. Open `instagram-activity-cleaner.user.js` in this repo and click **Raw**: Tampermonkey will offer to install it.
   Or: Tampermonkey → **Create a new script** → paste the code → **Save**.

> On Chrome and Brave, you may need to turn on **Developer mode** in `chrome://extensions` for userscripts to run.

## Usage

1. Log in to Instagram on desktop.
2. Open one of the pages above (for DMs: open the chat you want to clean).
3. A menu appears in the bottom-right corner. Use the tabs to pick what to do.
4. Set the pause if you want (in seconds), then click **Start**. For Unsend, the default is 0.5 seconds between messages.
5. Keep the tab open. Click **Stop** at any time.

## Tips

- **Deletions are permanent.** Removed likes, comments and unsent messages can't be restored.
- **Stories and Delete chat ask for confirmation** before doing anything.
- **Instagram rate-limits actions.** Going too fast can get your account temporarily blocked for a few hours. If that happens, stop the script and increase the pause (e.g. 30 to 60 seconds between batches, or 3 to 5 seconds between messages).
- For large amounts, run several short sessions instead of one very long one.

## Development

`instagram-activity-cleaner.user.js` is the only file to edit for the cleaning code. Then run `node build-extension.js` (Node 22.2 or later) to update the extension and its zip file.

## Troubleshooting

Items get checked but nothing is deleted? Or the panel doesn't show up?

1. Press **F12** and open the **Console** tab.
2. Look for lines starting with `[IG Cleaner]`.
3. Open an issue with those lines and a screenshot of the bottom bar.

Instagram changes its site often. The scripts find buttons by their text, but an Instagram update can still break them.

## Support

If this project helps you, you can [donate on Ko-fi](https://ko-fi.com/meuwly). Thank you!

## Disclaimer

This project is not affiliated with Instagram or Meta. It automates clicks on your own account, which may go against Instagram's Terms of Use. Use at your own risk.

## Credits

Unsend mode is based on [Instagram-DM-Unsender](https://github.com/Maxhem2/Instagram-DM-Unsender) by Maxhem2 (MIT).

## License

[MIT](LICENSE)

---

Made with ❤ by Timothée Meuwly
