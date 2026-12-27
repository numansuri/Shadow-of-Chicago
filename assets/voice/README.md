# Voices

Everything that is said in the game and known beforehand, spoken by Google's Gemini (AI-generated speech): the story, the Syndicate, and the scenes in the
streets, which six voices have recorded for people of different ages. 1,443 lines, 66 minutes, Opus, 32 kbit/s.

Do not edit these files by hand. Change the lines in `js/chapters.js` or `js/lines.js` and run `node tools/build-voices.mjs`: it records what is new,
checks every word, and removes what is no longer needed. A file is named after its voice and its text (`recordOf` in `js/voice.js`); `voices.json` lists
them all.
