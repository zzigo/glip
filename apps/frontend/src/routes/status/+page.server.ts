import { status } from '$lib/server/status';
import { dispomat } from '$lib/server/dispomat';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async () => {
	const [now, signs] = await Promise.all([status(), dispomat()]);
	return { status: now, dispomat: signs };
};
