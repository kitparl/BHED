# Language is part of gameplay

Use canonical locale IDs en and hi-Latn. Show them as English and Hinglish. Default to Hinglish for the first visit. Allow change before authentication and at any time. Persist the guest choice locally and account choice server-side. On sign-in prefer the saved account language. A language change rerenders text without remounting the current game, changing a seed, restarting a timer, closing a drawer or charging a second hint. Set document language and support keyboard focus.

The copy file is a starter dictionary, not complete localization. Derive typed keys. Validate placeholder names, interpolation escaping, plural forms and rich text safety. Format dates using en-IN where Roman-script display requires it. Localize errors, network banners, guest import prompts, hints, settings, onboarding, share messages, assistive text, boss dialogue and replay explanations. Translate meaning in conversational Roman Hindi. Keep common terms such as tap, swipe, gate, level and replay. Avoid literal machine translation and gender assumptions. No strings concatenated from fragments.

During development warn on missing translations and fall back to English. Release builds fail for missing keys, empty strings, raw developer labels, missing interpolation values or user-visible hardcoded copy. Copy can differ in length. Test at 200% zoom and with pseudo-localized labels 40% longer. Preserve world and character proper names. Never translate native IDs or numeric rule inputs.

Use each two-item entry in design/copy.json as [English, Hinglish].
