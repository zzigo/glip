/** manifest.json of zzigo/dispomat, with previews.json beside it. Its AGENTS.md says what each field means. */
export type Lang = 'en' | 'es' | 'nb' | 'de';
type Text = Partial<Record<Lang, string>>;
export type Folder = { key?: string; code?: string; instrument?: string; family?: string; inherits?: string; names?: Text; variants?: Folder[] };
export type Technique = {
	id: string; key: string; of?: string; alias?: string[]; name?: string; term?: string; order?: number; axis?: string; sign?: string;
	print?: string; states?: string[]; sco?: string | string[]; syno?: string; common?: boolean; glyph?: { set: string; code: string };
	symbols?: { file: string; svg: string }[]; example?: string; source?: string; license?: string; link?: string; media?: string[];
	text: Text; draft?: string[];
};
export type Dataset = { id: string; key: string; name?: string; technique?: string; data: string; count?: number; source?: string; license?: string };
export type Phrase = { key: string; text: Text; draft?: string[] };
export type Dispomat = {
	version: string; folders: Record<string, Folder>; techniques: Technique[]; phrases?: Phrase[]; datasets?: Dataset[];
	previews: Record<string, string>; from: 'github' | 'kept' | 'local'; read?: string;
};
