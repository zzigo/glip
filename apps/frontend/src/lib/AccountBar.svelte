<script lang="ts">
	import { onMount } from 'svelte';
	import { localHost, readAccount, signInUrl, type Account } from './account';

	let account = $state<Account>({ user: null, pods: [] });
	let ready = $state(false);
	let local = $state(true);

	onMount(() => {
		local = localHost();
		if (local) { ready = true; return; }
		void readAccount().then((a) => { account = a; ready = true; });
	});
</script>

{#if !local}
	<div class="account">
		{#if !ready}
			<span class="dim">cuenta…</span>
		{:else if account.user}
			<span>{account.user.name ?? account.user.email}</span>
			{#if account.pods.includes('sco')}<span class="dim">SCO</span>{/if}
			<form method="post" action="/auth/sign-out" data-sveltekit-reload><button type="submit">salir</button></form>
		{:else}
			<a href={signInUrl('/status')} data-sveltekit-reload>entrar</a>
		{/if}
	</div>
{/if}

<style>
	.account { display: flex; align-items: center; gap: 10px; margin-left: auto; }
	.account a, .account button { font: inherit; color: inherit; }
	.dim { color: var(--text-dim, #777); }
	form { margin: 0; }
	button { font: inherit; border: 1px solid var(--border, #ccc); background: transparent; padding: 3px 10px; cursor: pointer; }
</style>
