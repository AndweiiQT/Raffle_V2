/** Tidies a typed name: one space between words, none at the ends. clean_name() in supabase/schema.sql follows the same rule, so keep them in step. */
export const cleanName = (s: string) => s.normalize('NFC').replace(/\s+/g, ' ').trim();
