import { status } from '$lib/server/status';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async () => ({ status: await status() });
