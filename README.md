# GameCache - View and filter your boardgame collection

> [!WARNING]
> Project renamed: This project was previously called "MyBGG" and is now "GameCache". Existing deployments using the old name continue to work (asset names and the CORS proxy remain compatible), but new forks should use the new name and paths shown below.


_This repository is published as a **GitHub Template**. Create your own copy via "Use this template" (recommended) rather than forking. The canonical upstream lives at: https://github.com/EmilStenstrom/gamecache_

Create a beautiful, searchable website for your BoardGameGeek collection! This project downloads your games from BoardGameGeek, creates a database, and automatically hosts it as a website using GitHub Pages.

![Site preview](gamecache-preview.png)

**What you'll get:**
- A searchable website based on your board game collection from BoardGameGeek
- Automatic filtering by players, time, weight, categories, and more
- Rich game details from BoardGameGeek (ratings, descriptions, mechanics, and more)
- Free online hosting based off your GitHub account

## Quick Start Checklist

- [ ] **Create a new repository from this template** (green "Use this template" button → "Create a new repository")
- [ ] **Edit config.ini** with your BGG and GitHub usernames
- [ ] **Create a new public repository from this template** (green "Use this template" button → "Create a new repository")
- [ ] **Edit config.ini** with your BGG and GitHub usernames (required before next step!)
- [ ] **Get BGG token**: `python scripts/setup_bgg_token.py` (reads username from config.ini)
- [ ] **Enable GitHub Pages** in your repository settings
- [ ] **Install Python dependencies**: `pip install -r scripts/requirements.txt`
- [ ] **Validate setup**: `python scripts/validate_setup.py`
- [ ] **Generate database**: `python scripts/download_and_index.py --cache_bgg`
- [ ] **Discover rulebook URLs** (optional): `python scripts/discover_rulebooks.py --only-missing`
- [ ] **Visit your site**: `https://YOUR_USERNAME.github.io/gamecache`
- [ ] **Enable hourly updates** (optional): `python scripts/enable_hourly_updates.py`

💡 **New to this?** Follow the detailed instructions below.

> **Note about BGG tokens**: BGG is transitioning to requiring API tokens. Run the setup_bgg_token.py script to generate a valid token!

## Requirements

* [GitHub](https://github.com) account (free). We will store and share your database using GitHub Releases.
* [BoardGameGeek](https://boardgamegeek.com) account (free). We will fetch all your games and game metadata from here.
* Computer with Python 3.14 installed (the version used by CI and the committed dependency lock).
   <details>
   <summary>Using a different Python version?</summary>
   The committed dependency lock targets Python 3.14. To use a different Python version, install `pip-tools` (`pip install pip-tools`) and regenerate the lock for that interpreter:
      ```bash
      pip-compile scripts/requirements.in -o scripts/requirements.txt
      ```
   Then install the regenerated dependencies and verify the project in that environment.
   </details>

## Getting started

1. **Create a public repository from this template.**
   <details>
      <summary>Details</summary>
   On the repository page click the green **Use this template** button → **Create a new repository**. Pick a name (you can keep `gamecache` or choose something else). Make sure you make the repository **public**, or else you will have to pay to use GitHub Pages. Leave **Include all branches** unchecked. Click **Create repository**. You now have your own independent copy of gamecache.
   </details>

2. **Update the config.ini file** with your details:

   **Easy way (recommended)**: Edit directly on GitHub:
   * Go to the repository you just created on GitHub
   * Click on `config.ini`
   * Click the pencil icon (✏️) to edit
   * Replace `YOUR_NAME` with your name (for the website title)
   * Replace `YOUR_BGG_USERNAME` with your BoardGameGeek username
   * Replace `YOUR_GITHUB_USERNAME` with your GitHub username
   * Scroll down and click **"Commit changes"**

   **Example**: If your name is John, BGG username is `johnsmith`, and GitHub username is `johnsmith123`:
   ```ini
   # GameCache Configuration
   # Edit the values below with your information

   title = "John's boardgames"
   bgg_username = johnsmith
   github_repo = johnsmith123/gamecache
   ```

   ⚠️ **Important**: Make sure your config is valid! Common mistakes:
   - Missing `=` between key and value
   - For values with apostrophes or spaces, use quotes: `title = "John's boardgames"`

   **How to find your BGG username**: It's in your BoardGameGeek profile URL. For example, if your profile is `https://boardgamegeek.com/user/johnsmith`, your username is `johnsmith`.

   <details>
      <summary>Alternative: Edit on your computer</summary>

      * Clone your new project: `git clone https://github.com/YOUR_USERNAME/REPO_NAME.git`
      * Edit the `config.ini` file
      * Commit and push your changes:
      ```bash
      git add config.ini
      git commit -m "Update config.ini with my details"
      git push
      ```
   </details>

3. **Get a BGG Application Token**:

   To access BoardGameGeek's API, you need an application token. GameCache provides a fully automated setup:

   ```bash
   python scripts/setup_bgg_token.py
   ```

   <details>
      <summary>What happens during token setup</summary>

      **Process**:
      * The script reads your BGG username from `config.ini` (make sure you edited it first!)
      * It automatically generates a token for you using GameCache's shared BGG application
      * The token is saved securely to a `.env` file (not committed to git)
      * **No manual application registration needed** - everything is handled automatically!

      **Important notes**:
      * Please use the API responsibly - rate limiting is shared across all GameCache users
      * The token is stored in `.env` as `GAMECACHE_BGG_TOKEN` (kept private)

      **Success indicators**:
      * You'll see "✅ Token generated successfully!"
      * You'll see "✅ Token saved to .env"
      * A `.env` file is created in your project root (not committed to git)

      **If the automated setup fails**: Contact the GameCache maintainer or file an issue on GitHub
   </details>

4. **Enable GitHub Pages** to host your website:
   <details>
      <summary>Step-by-step instructions</summary>

      * Go to your repository on GitHub
      * Click the **Settings** tab (at the top of your repository page)
      * Scroll down to **Pages** in the left sidebar and click it
      * Under "Source", select **Deploy from a branch**
      * Under "Branch", choose **master**
      * Leave the folder as **/ (root)**
      * Click **Save**

      **Verification**: You should see a green checkmark and a message like "Your site is published at https://YOUR_USERNAME.github.io/gamecache". This might take a few minutes to appear.

      ⏰ **Note**: GitHub Pages can take 5-10 minutes to activate. Your website will be available at: `https://YOUR_USERNAME.github.io/gamecache` (after you generate your database in step 6)
   </details>

5. **Install the required Python libraries**:
   ```bash
   pip install -r scripts/requirements.txt
   ```

   <details>
      <summary>Python installation help</summary>

      **If you don't have Python installed:**
      * Download Python 3.14 from https://python.org
      * During installation, make sure to check "Add Python to PATH"
      * Restart your terminal/command prompt after installing

      **If the command above doesn't work, try:**
      * `pip3 install -r scripts/requirements.txt`
      * `python -m pip install -r scripts/requirements.txt`
      * `python3 -m pip install -r scripts/requirements.txt`

      **Verification**: You should see messages about packages being installed successfully. If you see "Successfully installed..." at the end, you're good to go!
   </details>

6. **Validate your setup** (optional but recommended):
   ```bash
   python scripts/validate_setup.py
   ```

   This checks that your config.ini is valid, your BGG username exists, and all Python dependencies are installed. If everything looks good, proceed to step 7!

7. **Generate your database**:
   ```bash
   python scripts/download_and_index.py
   ```

7.5 **(Optional) Add digital ownership metadata and game overrides**:

   Use the web editor:
   1. Start a local static server from the project root:
      ```bash
      python -m http.server 8000
      ```
   2. Open `http://localhost:8000/sidecar-editor.html`
   3. Click **Load game_metadata_overrides.json** (or **Import JSON**)
   4. Edit entries and use **Download JSON** or **Save to File**
   5. Place the updated file at `data/game_metadata_overrides.json`

   To use the in-editor **Force Digital Search (All Sources)** button (single-game lookup across Yucata/Tabletopia/VASSAL/TTS/BrettspielWelt/Boardspace, ignoring candidate-family gates), start the editor with the API-enabled server instead:
   ```bash
   python scripts/sidecar_editor_server.py --port 8000
   ```

   The terminal editor still exists for simple one-off edits, but the web editor is the supported path for the multi-store layout:
   ```bash
   python scripts/edit_game_sidecar.py
   ```

   You can also edit `data/game_metadata_overrides.json` directly and add entries keyed by BGG game ID.
   `name` and `short_description` describe the **base game**.
   `rulebooks` and `supplemental_files` support multiple document links.
   Each OS entry (`android`, `ios`, `pc`) is a list of store/service rows.
   Platform status keys are optional (`owned`, `wishlisted`, `preordered`) and are treated as `false` when omitted.

    Example:
    ```json
    {
       "games": {
          "12345": {
             "name": "Root Digital",
             "short_description": "Official async implementation with scripted tutorials.",
             "rulebooks": [
                {
                   "name": "Core Rulebook",
                   "url": "https://cdn.example.com/root-core-rulebook.pdf"
                },
                {
                   "name": "Law of Root",
                   "url": "https://cdn.example.com/root-law-of-root.pdf"
                }
             ],
             "supplemental_files": [
                {
                   "name": "Player Aid",
                   "url": "https://cdn.example.com/root-player-aid.pdf"
                }
             ],
             "android": [
                {
                   "store": "Play Store",
                   "owned": true,
                   "url": "https://play.google.com/store/apps/details?id=example"
                },
                {
                   "store": "Humble",
                   "wishlisted": true
                }
             ],
             "ios": [
                {
                   "store": "App Store",
                   "wishlisted": true,
                   "url": "https://apps.apple.com/us/app/example/id123456789"
                }
             ],
             "pc": [
                {
                   "store": "Steam",
                   "preordered": true,
                   "url": "https://store.steampowered.com/app/000000/Example/"
                },
                {
                   "store": "Epic",
                   "owned": true
                }
             ]
          }
       }
    }
    ```

    Then run `python scripts/download_and_index.py` again to bake that data into SQLite.
    The site reads digital metadata from SQLite only (single pipeline).

   To auto-create missing stubs for game ids found in SQLite:
   ```bash
   python scripts/sync_game_sidecar.py
   ```

   Preview only (no file changes):
   ```bash
   python scripts/sync_game_sidecar.py --dry-run
   ```

   **Custom promo classification**:
   Edit `data/custom_overrides.json` when BGG has classified an
   item incorrectly. Add records to `promos` to force promo status, or
   to `not_promos` to force normal-item status. Each entry includes a readable
   `name` next to its BGG `id`. Custom integration rules can be added to
   `custom_integrates` and `custom_integrates_copy`. Expansion and accessory
   remappings belong in `expansion_mappings` and `accessory_mappings`; special
   base-game and unpublished-copy rules use `base_game_ids` and
   `unpublished_collection_ids`. Use `merged_games` to show one owned edition
   while importing description, rankings, and relationships from another BGG
   entry; the displayed edition uses `id` and the details source uses `baseId`.
   Merged relationships are deduplicated, with contained items taking priority
   over expansions. The overrides are applied by the indexer on the next
   database update. To apply edits without a full BGG sync, save the JSON files
   and click **Resync Custom Data** in the Custom Overrides page.

   **Boardgame groups**:
   To add a newly acquired game before it exists in SQLite, use **Games**
   → enter its BGG ID → **Create / Open**, then set its name and save
   `data/game_metadata_overrides.json`. Switch to **Boardgame Groups** and search
   by that BGG ID or name; sidecar-only games are marked explicitly and can be
   added without a collection ID. Save `data/custom_overrides.json` as well.
   After the next full BGG database update, use **Resync Custom Data** to resolve
   the pending member to its collection copy.

   Open the **Boardgame Groups** tab in the sidecar editor. Select a group or
   click **Create group**, set its name and relationship, then search the
   collection to add members. Search accepts names, BGG IDs, and collection IDs;
   duplicate copies are listed separately. Choose one member's radio button as
   the representative. Remove members or delete groups without deleting games.
   Use **Save JSON As...** to save `data/custom_overrides.json` (or download and
   replace that file), then **Resync Custom Data** with the API-enabled server.
   This saves Custom Overrides edits and boardgame groups together.

   `boardgame_groups` in `data/custom_overrides.json` stores each group once:
   ```json
   {
     "boardgame_groups": [
       {
         "id": "advancequest",
         "name": "AdvanceQuest",
         "relationship": "system",
         "members": [
           {"id": 338692, "name": "AdvanceQuest: Among I, The Fungi", "collectionId": 97117472},
           {"id": 365873, "name": "AdvanceQuest: An Abduction in Darkhill", "collectionId": 109587707}
         ],
         "representative": {"id": 338692, "collectionId": 97117472}
       }
     ]
   }
   ```
   Group IDs are stable when names change. `relationship` is `system` for
   interoperable games, `family` for closely related games, or `sequel`/`series`
   for lineage relationships. System and family groups collapse to a representative
   tile and expand in place. A search matching a non-representative member still
   shows that game even when its representative does not match.

   A member's optional `collectionId` selects an exact copy. Without it, BGG ID
   and name identify the member, with a unique BGG ID as a fallback for renamed
   or merged editions. Missing or ambiguous members produce warnings rather than
   silently selecting a different copy. The representative references a member
   by `id` and `collectionId`, or by `id` and `name` when no collection ID exists.
   At least one member and exactly one representative are required.

   SQLite stores groups in `boardgame_groups` and ordered memberships in
   `boardgame_group_members`, not duplicated JSON on every game. Full indexing
   and custom-data resync use the same resolver. To migrate an older checkout's
   flat group data and local database, preview and then apply:
   ```bash
   python scripts/migrate_boardgame_groups.py
   python scripts/migrate_boardgame_groups.py --apply
   ```
   This updates the source JSON, SQLite, and compressed SQLite snapshot. Existing
   ambiguous same-name copies are pinned using the previous database's membership.
   Alternate files can be supplied with `--custom` and `--db`.

   Run focused group tests from the repository root:
   ```bash
   python -m unittest scripts.test_boardgame_groups
   node --test scripts/test_boardgame_groups.js
   ```

8. **(Optional) Discover rulebook URLs**:
   ```bash
   python scripts/discover_rulebooks.py --only-missing
   ```

   This runs as a separate enrichment step and stores discovered rulebook URL
   candidates directly on each game record in SQLite.

9. **(Optional) Download rulebooks and upload to Backblaze B2**:
   ```bash
   export B2_KEY_ID="your-key-id"
   export B2_APPLICATION_KEY="your-application-key"
   export B2_BUCKET_ID="your-bucket-id"
   python scripts/upload_rulebooks.py --only-missing-assets --verbose
   ```

   This step attempts to download each discovered rulebook and stores upload
   metadata in `games.rulebook_assets` for downstream indexing.

   By default, it prioritizes non-BGG links and skips BGG filepage URLs.
   To allow BGG links as fallback:
   ```bash
   python scripts/upload_rulebooks.py --only-missing-assets --allow-bgg-fallback --verbose
   ```

   <details>
      <summary>What to expect</summary>

      **⏰ Time**: First run takes 5-15 minutes depending on your collection size
      **🔍 Process**: The script will:
      1. Download all your games from BoardGameGeek (this is the slow part)
      2. Create a SQLite database with your games and their metadata
      3. Compress it to save space
      4. Ask you to authenticate with GitHub (opens browser)
      5. Upload it as a GitHub release

      **GitHub Authentication** (happens during step 4):
      * The script will print a URL and a device code
      * Your browser will open to GitHub
      * Enter the device code when prompted
      * Sign in to your GitHub account
      * Click "Authorize" to give permission
      * Return to your terminal - the upload will continue automatically

      **Success indicators**:
      * You'll see "Imported X games and Y expansions from boardgamegeek"
      * You'll see "Created SQLite database with X games and Y expansions"
      * You'll see "Successfully uploaded to GitHub: [URL]"
      * Your website will be available at: `https://YOUR_USERNAME.github.io/gamecache`
   </details>

## 🔄 Enable Automatic Hourly Updates (Optional)

Want your website to stay up-to-date automatically? You can enable hourly updates that will sync your collection from BoardGameGeek every hour without any manual work!

**Requirements**: You must complete the Getting Started steps above first.

**To enable hourly updates**:
```bash
python scripts/enable_hourly_updates.py
```

<details>
   <summary>How it works</summary>

   **What this does**:
   * Sets up GitHub Actions to run automatically every hour
   * Downloads your latest collection from BoardGameGeek
   * Updates your website with any new games, ratings, or plays
   * Completely automated - no manual work required

   **What to expect**:
   * The script extracts your GitHub authentication token from your local setup
   * Creates a secure repository secret for GitHub Actions to use
   * Enables the hourly workflow that's already configured in your repository

   **Privacy & Security**:
   * Your authentication token is stored securely as a GitHub repository secret
   * Only your repository's automated workflows can access it
   * The token has minimal permissions (only access to create releases)

   **After setup**:
   * Check the "Actions" tab in your GitHub repository to see the hourly runs
   * Your website will automatically reflect any changes to your BGG collection
   * Updates happen every hour on the hour (e.g., 1:00 PM, 2:00 PM, etc.)
</details>

## What to Expect

**First-time setup**: 15-30 minutes total
- Steps 1-4: 5-10 minutes (mostly waiting for downloads)
- Step 5 (validation): 30 seconds
- Step 6 (database generation): 5-15 minutes (depends on collection size)
- GitHub Pages activation: 5-15 minutes (happens automatically in background)

**Collection sizes and timing**:
- Small collection (< 50 games): 1-3 minutes
- Medium collection (50-200 games): 3-5 minutes
- Large collection (200+ games): 5-10 minutes

**What the script downloads**:
- Basic game information (name, year, players, etc.)
- Detailed metadata (categories, mechanics, descriptions)
- Ratings and rankings from BGG
- Game images (thumbnails)
- Your personal data (ratings, plays, comments)

## Troubleshooting

### Common Setup Issues

**"No games imported" error**:
- Check that your BGG username in `config.ini` is correct (spelling and casing)
- Make sure your BoardGameGeek collection is set to public ([BGG Collection Settings](https://boardgamegeek.com/collection/settings))
- Verify you have games marked as "owned" in your BGG collection
- Try the validation script: `python scripts/validate_setup.py`

**"pip not found" or "python not found"**:
- Make sure Python 3.14 is installed to use the committed dependency lock. For other versions, regenerate the lock as described in [Requirements](#requirements).
- On Windows: Make sure "Add Python to PATH" was checked during installation
- Try alternatives: `python3` instead of `python`, `pip3` instead of `pip`
- On Windows: Try `py -m pip install -r scripts/requirements.txt`

**GitHub authentication fails**:
- Make sure you're logged into GitHub in your browser
- Check your internet connection
- Clear your browser cache and try again
- Make sure popup blockers aren't preventing the GitHub page from opening
- If you see `CERTIFICATE_VERIFY_FAILED`, reinstall dependencies with `pip install -r scripts/requirements.txt`
- If `CERTIFICATE_VERIFY_FAILED` continues after reinstalling, your machine may be missing a root certificate or intercepting HTTPS traffic (proxy/antivirus)

**BGG token generation fails**:
- Check your internet connection
- Verify your BGG username is correct (no spaces, special characters)
- If the automated token generator is temporarily unavailable, please file an issue on GitHub or contact the maintainer

**"Authorization" errors when downloading from BGG**:
- Make sure you ran `python scripts/setup_bgg_token.py` first
- Check that `.env` file exists with `GAMECACHE_BGG_TOKEN=...`
- Make sure the environment variable is exported: `export GAMECACHE_BGG_TOKEN=$(grep GAMECACHE_BGG_TOKEN .env | cut -d= -f2)`
- Try regenerating your token by running the setup script again

**Website shows "Loading database..." forever**:
- **Most common**: GitHub Pages isn't enabled yet → Go to Settings → Pages and enable it
- **Second most common**: Script hasn't been run yet → Run `python scripts/download_and_index.py --cache_bgg`
- Wait 10-15 minutes after enabling GitHub Pages (it takes time to activate)
- Check that the script said "Successfully uploaded to GitHub" when you ran it
- Try accessing your site in an incognito/private browser window (clears cache)

**Invalid configuration syntax**:
- Make sure each line follows the format: `key = value`
- For values with apostrophes or spaces, use quotes: `title = "John's boardgames"`
- Check that there are no extra spaces around the `=` sign
- Comments should start with `#`
- If syntax highlighting looks broken, make sure apostrophes are inside quotes

### Less Common Issues

**Script runs but no games appear on website**:
- Check your BGG collection privacy settings (must be public)
- Make sure games are marked as "owned" in your BGG collection
- Try running without `--cache_bgg` to get fresh data: `python scripts/download_and_index.py`

**"Failed to fetch database" error on website**:
- The script upload might have failed - check for "Successfully uploaded" message
- GitHub releases might not be working - check your repository's Releases tab
- Try running the script again

**Website loads but search/filtering doesn't work**:
- Check browser console for JavaScript errors (F12 → Console tab)
- Try refreshing the page or clearing browser cache
- Make sure JavaScript is enabled in your browser

## Using your website

Once you've generated your database, you'll have a working website for browsing and searching your board game collection. The website:

* **Loads your data**: Fetches the SQLite database from your GitHub releases
* **Provides search**: Real-time search and filtering of your games
* **Shows game details**: Rich information from BoardGameGeek including ratings, descriptions, mechanics, etc.

To view your website:
- Go to: `https://YOUR_USERNAME.github.io/gamecache`
- Or view it locally by running `python -m http.server` and opening `http://localhost:8000`

## Working with the site locally (optional)

You can also run the website locally on your computer:

1. Start a local web server:
   ```bash
   python -m http.server
   ```

2. Open your browser to `http://localhost:8000`

This is useful for testing changes to the website before pushing them to GitHub.

## Updating your database

To update your database with new games or changed ratings:

1. Run the script again:
   ```bash
   python scripts/download_and_index.py
   ```

2. A new release will be created automatically with the updated database

3. Your website will automatically use the new database (may take a few minutes)

## Advanced usage

* **Skip GitHub upload** (for testing): Add `--no_upload` flag
* **Enable debug logging**: Add `--debug` flag
* **Use custom config file**: Add `--config path/to/config.ini`

## Keeping Your Copy Updated

Because you created your repository from a **template** (not a fork), GitHub will NOT show the built‑in "Sync fork" button. Updating is still easy:

1. (First time) **Add upstream remote**:
   ```bash
   git remote add upstream https://github.com/EmilStenstrom/gamecache.git
   ```
2. **Fetch upstream**:
   ```bash
   git fetch upstream
   git merge upstream/master
   ```
3. **Merge or rebase** the main branch (pick one style and stick with it):
   ```bash
   git checkout main
   git merge upstream/main   # keeps explicit merge commits
   # or
   git rebase upstream/main  # linear history
   ```
4. **Resolve any conflicts**, update dependencies if needed, then:
   ```bash
   pip install -r scripts/requirements.txt
   git push
   ```

### Watching for Upstream Changes
Star or watch the upstream repo to get notified of releases. Release notes will summarize noteworthy changes (schema, flags, etc.).

### Updating after the rename

If your fork predates the rename, or you see errors like:

```
remote: Repository not found.
fatal: repository 'https://github.com/EmilStenstrom/mybgg.git/' not found
```

Update your `upstream` to the new URL and pull the latest changes:

```bash
git remote set-url upstream https://github.com/EmilStenstrom/gamecache.git
git fetch upstream
git checkout master
git merge upstream/master
```

## Credits

* Meeple icon (CC4 Attribution): https://icon-icons.com/icon/meeple/38522#256
* BoardGameGeek API for game data
* Mobile testing with: <a href="https://www.browserstack.com"><img src="https://raw.githubusercontent.com/EmilStenstrom/gamecache/master/Browserstack-logo@2x.png" height="25" alt="Browserstack" style="vertical-align: top"></a>
