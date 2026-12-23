function resolveApiBase(): string {
    if (import.meta.env.DEV) {
        return `${window.location.protocol}//${window.location.hostname}:8080`;
    }
    return import.meta.env.VITE_API_BASE_URL;
}

const APP_PATH = resolveApiBase();

/** Absolute URL of a backend path, e.g. for <img src> */
export const apiUrl = (path: string) => `${APP_PATH}${path}`;

/** The value of a parameter in buildPath; undefined or null leaves the parameter out. */
export type ParamValue = string | number | boolean | null | undefined;
export type Params = Record<string, ParamValue>;

/**
 * Fills placeholders like {id} in the path template and puts remaining defined parameters into the query string.
 */
export function buildPath(template: string, params: Params = {}): string {
    let path = template;
    const query = new URLSearchParams();
    for (const [name, value] of Object.entries(params)) {
        if (value === undefined || value === null) continue;
        const placeholder = `{${name}}`;
        if (path.includes(placeholder)) {
            path = path.replace(placeholder, encodeURIComponent(String(value)));
        } else {
            query.set(name, String(value));
        }
    }
    const search = query.toString();
    return search ? `${path}?${search}` : path;
}

/** Absolute URL of a backend path with its parameters filled in, e.g. for <img src>; see buildPath. */
export const buildUrl = (template: string, params?: Params) => apiUrl(buildPath(template, params));

export interface ApiError extends Error {
    status: number;
    response: { status: number; text: string };
}

async function toApiError(response: Response): Promise<ApiError> {
    const text = await response.text();
    return Object.assign(new Error(`Request failed with status ${response.status}`), {
        status: response.status,
        response: { status: response.status, text },
    });
}

async function readJson<T>(response: Response): Promise<T> {
    if (response.status === 204) {
        return undefined as T;
    }
    const text = await response.text();
    if (!text) {
        return undefined as T;
    }
    return JSON.parse(text) as T;
}

/** What a read-only GET controller accepts: apiClient asks the backend, storedApi reads the service worker cache. */
export interface ApiReader {
    get<T>(path: string, params?: Params): Promise<T>;
}

class APIClient implements ApiReader {

    private token: string | null = null;
    private unauthorizedListeners = new Set<() => void>();

    onUnauthorized(listener: () => void): () => void {
        this.unauthorizedListeners.add(listener);
        return () => this.unauthorizedListeners.delete(listener);
    }

    /** Informs listeners that the backend rejected the given token, ignoring stale tokens from older requests. */
    notifyUnauthorized(forToken: string | null) {
        if (forToken && this.token === forToken) {
            this.unauthorizedListeners.forEach((listener) => listener());
        }
    }

    setToken(token: string | null) {
        this.token = token;
    }

    getToken(): string | null {
        return this.token;
    }

    async fetchRaw(method: string, path: string, options: {
        params?: Params;
        body?: BodyInit;
        headers?: Record<string, string>;
    } = {}): Promise<Response> {
        const sentToken = this.token;
        const headers: Record<string, string> = { ...options.headers };
        if (sentToken) {
            headers["Authorization"] = `Bearer ${sentToken}`;
        }
        const response = await fetch(buildUrl(path, options.params), {
            method,
            headers,
            body: options.body,
        });
        if (!response.ok) {
            if (response.status === 401) {
                this.notifyUnauthorized(sentToken);
            }
            throw await toApiError(response);
        }
        return response;
    }

    async get<T>(path: string, params?: Params): Promise<T> {
        const response = await this.fetchRaw("GET", path, { params });
        return readJson<T>(response);
    }

    async post<T>(path: string, options: { params?: Params; body?: unknown } = {}): Promise<T> {
        const hasBody = options.body !== undefined;
        const response = await this.fetchRaw("POST", path, {
            params: options.params,
            headers: hasBody ? { "Content-Type": "application/json" } : undefined,
            body: hasBody ? JSON.stringify(options.body) : undefined,
        });
        return readJson<T>(response);
    }

    async delete<T>(path: string, params?: Params): Promise<T> {
        const response = await this.fetchRaw("DELETE", path, { params });
        return readJson<T>(response);
    }

    async postFile<T>(path: string, file: File, params?: Params): Promise<T> {
        const formData = new FormData();
        formData.append("file", file);
        const response = await this.fetchRaw("POST", path, { params, body: formData });
        return readJson<T>(response);
    }
}

export const apiClient = new APIClient();

/**
 * Looks like apiClient to GET controllers, but never asks the backend: it answers with the stored copy
 * from Cache Storage, so cached data appears at once even while the backend still wakes up.
 * Fails when nothing is stored, so "nothing stored" can't be mistaken for an empty answer.
 */
export const storedApi: ApiReader = {
    async get<T>(path: string, params?: Params): Promise<T> {
        const url = buildUrl(path, params);
        const response = await caches.match(url, { ignoreVary: true });
        if (!response) {
            throw new Error(`Nothing stored for ${url}`);
        }
        return (await response.json()) as T;
    },
};
