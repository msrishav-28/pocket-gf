# Bundled typefaces

These are the exact, unmodified WOFF2 font files from the approved Maison du Désir editorial baseline, previously downloaded by Next.js from Google Fonts. The application now serves them locally; building and visiting the site no longer requires Google Fonts access.

- **Sansita:** Copyright 2016 The Sansita Project Authors. [Bundled OFL notice](licenses/sansita-OFL.txt), [upstream notice](https://github.com/google/fonts/blob/main/ofl/sansita/OFL.txt).
- **Nunito Sans:** Copyright 2016 The Nunito Sans Project Authors. [Bundled OFL notice](licenses/nunitosans-OFL.txt), [upstream notice](https://github.com/google/fonts/blob/main/ofl/nunitosans/OFL.txt).
- **Lora:** Copyright 2011 The Lora Project Authors, with Reserved Font Name Lora. [Bundled OFL notice](licenses/lora-OFL.txt), [upstream notice](https://github.com/google/fonts/blob/main/ofl/lora/OFL.txt).

All three families are distributed under the SIL Open Font License 1.1, reproduced in full in the bundled notices. They retain their own license rather than becoming covered by the application's license. No font files were renamed internally or modified.

[manifest.json](manifest.json) records every file's SHA-256 and the original font-face family/style/weight/subset associations. All 36 font files and their original subset/fallback rules were retained to preserve the approved rendering and character coverage. The baseline's ten Latin preloads are preserved in the root layout.

When updating a typeface, retain its required notices, update the manifest from the actual bytes, and verify rendered typography against the approved baseline. Do not silently substitute a different font or regenerate visual expectations to conceal a change.
