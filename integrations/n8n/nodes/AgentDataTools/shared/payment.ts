import {
	NodeApiError,
	type IExecuteSingleFunctions,
	type IHttpRequestOptions,
	type IN8nHttpFullResponse,
	type INodeExecutionData,
	type INodeProperties,
	type INodePropertyOptions,
	type JsonObject,
} from 'n8n-workflow';

const CREDITS_URL = 'https://agent-data-tools.revmesh2074.workers.dev/credits';

/** Every error status except 402, so that n8n still reports all the others as it always has. */
const OTHER_ERRORS = Array.from({ length: 200 }, (_, i) => 400 + i).filter((status) => status !== 402);

/**
 * n8n reports a 402 as "check your payment details" and drops the body, which is where the service
 * says how to pay. This puts the checkout link in the error the user (or an AI agent) reads.
 */
export async function explainPaymentRequired(
	this: IExecuteSingleFunctions,
	items: INodeExecutionData[],
	response: IN8nHttpFullResponse,
): Promise<INodeExecutionData[]> {
	if (response.statusCode !== 402) return items;
	let body: JsonObject = {};
	try {
		// A speech request asks for bytes, so its refusal arrives as bytes too.
		body = (Buffer.isBuffer(response.body) ? JSON.parse(response.body.toString()) : response.body) as JsonObject;
	} catch {
		// Not JSON: the general credits page below still tells the user where to go.
	}
	const offer = (body?.payByCard as { smallestPack?: { buy?: unknown } } | undefined)?.smallestPack?.buy;
	const buy = typeof offer === 'string' && offer.startsWith('https://') ? offer : CREDITS_URL;
	throw new NodeApiError(this.getNode(), { error: 'Payment required' }, {
		httpCode: '402',
		message: 'This call needs credits',
		description: `$1 buys 1,000 credits. Pay by card at ${buy} , put the key shown after payment into this node's Agent Data Tools credential, then run the workflow again.`,
	});
}

/**
 * Without a key, asks for one of the service's free calls (`trial=1`, GET only), so a first run can
 * work before anything is bought. With a key nothing changes: the call is paid from its credits.
 */
export async function askForFreeCallWithoutKey(
	this: IExecuteSingleFunctions,
	requestOptions: IHttpRequestOptions,
): Promise<IHttpRequestOptions> {
	if ((requestOptions.method ?? 'GET') !== 'GET' || requestOptions.qs?.sample) return requestOptions;
	const key = await this.getCredentials('agentDataToolsApi').then(
		(credentials) => credentials?.apiKey,
		() => undefined,
	);
	if (key) return requestOptions;
	return { ...requestOptions, qs: { ...requestOptions.qs, trial: '1' } };
}

/** Adds the two functions above to every operation of the node. */
export function withPaymentHelp(properties: INodeProperties[]): INodeProperties[] {
	return properties.map((property) => {
		if (property.name !== 'operation') return property;
		return {
			...property,
			options: (property.options as INodePropertyOptions[]).map((option) => ({
				...option,
				routing: {
					...option.routing,
					// "Find a tool" is free anyway and never sends a key.
					...(option.value === 'find'
						? {}
						: {
								send: {
									...option.routing?.send,
									preSend: [...(option.routing?.send?.preSend ?? []), askForFreeCallWithoutKey],
								},
							}),
					request: {
						...option.routing?.request,
						ignoreHttpStatusErrors: { ignore: true as const, except: OTHER_ERRORS },
					},
					output: {
						...option.routing?.output,
						postReceive: [explainPaymentRequired, ...(option.routing?.output?.postReceive ?? [])],
					},
				},
			})),
		};
	});
}
