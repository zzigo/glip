/** manifest.json of zzigo/dispomat, with previews.json beside it. Its AGENTS.md says what each field means. */
export type Lang = 'en' | 'es' | 'nb' | 'de';
type Text = Partial<Record<Lang, string>>;
export type Folder = { key?: string; code?: string; instrument?: string; family?: string; inherits?: string; path?: string; names?: Text; variants?: Folder[] };
export type PoseProp = { prop: string; bone: string; position?: [number, number, number]; rotation?: [number, number, number, number] };
export type PoseView = { preset?: 'front' | 'side' | 'threequarter' | 'top'; azimuth?: number; elevation?: number };
export type PoseData = { version: string; hand?: 'right' | 'left'; style?: 'plain' | 'realistic'; root?: [number, number, number]; joints: Record<string, [number, number, number, number]>; view?: PoseView; props?: PoseProp[] };
export type Technique = {
	id: string; key: string; of?: string; alias?: string[]; name?: string; term?: string; order?: number; axis?: string; sign?: string;
	print?: string; states?: string[]; sco?: string | string[]; syno?: string; common?: boolean; glyph?: { set: string; code: string };
	symbols?: { file: string; svg: string }[]; example?: string; source?: string; license?: string; link?: string; media?: string[];
	pose?: PoseData; model?: string; view?: string; mirror?: boolean;
	/** What to have at hand and what to do, step by step. */
	needs?: Partial<Record<Lang, string[]>>; do?: Partial<Record<Lang, string[]>>;
	/** Films and sounds of a local vault whose rights are not settled: never on GitHub. */
	pending?: string[];
	text: Text; draft?: string[];
};
export type Table = { id: string; key: string; name?: string; source?: string; rows: Record<string, string>[] };
export type Dataset = { id: string; key: string; name?: string; technique?: string; data: string; count?: number; source?: string; license?: string };
export type Phrase = { key: string; text: Text; draft?: string[] };
export type Dispomat = {
	version: string; folders: Record<string, Folder>; techniques: Technique[]; phrases?: Phrase[]; datasets?: Dataset[]; tables?: Table[];
	previews: Record<string, string>; from: 'github' | 'kept' | 'local'; read?: string;
};
