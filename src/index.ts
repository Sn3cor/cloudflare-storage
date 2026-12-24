export default {
	async fetch(request: Request, env: Env): Promise<Response> {
		if (request.method != "GET") {
			return new Response("Method Not Allowed", {
				status: 405,
				headers: {
					Allow: "GET"
				}
			})
		}
		const url = new URL(request.url);
		const key = url.pathname.slice(1);

		const object = await env.ScheduleBucket.get(key)
		if (object === null) {
			return new Response("Not Found", { status: 404 })
		}

		const headers = new Headers();
		object.writeHttpMetadata(headers);

		return new Response(object.body, { headers })

	}
} satisfies ExportedHandler<Env>;
