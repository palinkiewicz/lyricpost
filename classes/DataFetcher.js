class DataFetcher {
    constructor() {
        /** @type {string | null} */
        this.country = localStorage.getItem(COUNTRY_STORAGE_KEY) || null;
        /** @type {((code: string) => void) | null} */
        this.onCountryDetected = null;

        if (!this.country) {
            this.detectCountryOnVisit();
        }
    }

    /**
     * Fetches the user's country on site visit when nothing is stored in
     * localStorage yet. Saves to localStorage only if api.country.is succeeds;
     * otherwise leaves localStorage empty and falls back to US.
     *
     * @private
     */
    detectCountryOnVisit() {
        fetch('https://api.country.is/')
            .then((response) => {
                if (!response.ok) {
                    throw new Error(`Country lookup failed: ${response.status}`);
                }
                return response.json();
            })
            .then((data) => {
                const code = data?.country?.toUpperCase();
                if (!code || !/^[A-Z]{2}$/.test(code)) {
                    return;
                }
                // Respect a manual selection made while the request was in flight.
                if (localStorage.getItem(COUNTRY_STORAGE_KEY)) {
                    return;
                }
                this.country = code;
                localStorage.setItem(COUNTRY_STORAGE_KEY, code);
                if (this.onCountryDetected) {
                    this.onCountryDetected(code);
                }
            })
            .catch(() => {
                // Blocked (e.g. by adblock) or offline; keep US default in memory only.
            });
    }

    /**
     * Returns the active 2-letter uppercase country code for display.
     *
     * @returns {string}
     */
    getCountryCode() {
        return (localStorage.getItem(COUNTRY_STORAGE_KEY) || this.country || 'US').toUpperCase();
    }

    /**
     * Saves a user-selected 2-letter country code to localStorage.
     *
     * @param {string} code
     */
    setCountryCode(code) {
        const normalized = code.toUpperCase();
        this.country = normalized;
        localStorage.setItem(COUNTRY_STORAGE_KEY, normalized);
    }

    /**
     * Fetches JSONP data via a temporary script tag (iTunes Search API
     * does not send CORS headers for browser fetch()).
     *
     * @private
     * @param {string} url
     * @returns {Promise<object>}
     */
    fetchJsonp(url) {
        return new Promise((resolve, reject) => {
            const callbackName = `__itunesJsonp_${Date.now()}_${Math.random()
                .toString(36)
                .slice(2)}`;
            const script = document.createElement('script');
            let timeoutId = null;

            const cleanup = () => {
                if (timeoutId !== null) {
                    clearTimeout(timeoutId);
                }
                delete window[callbackName];
                script.remove();
            };

            window[callbackName] = (data) => {
                cleanup();
                resolve(data);
            };

            script.onerror = () => {
                cleanup();
                reject(new Error('Failed to load iTunes search results'));
            };

            timeoutId = setTimeout(() => {
                cleanup();
                reject(new Error('iTunes search request timed out'));
            }, 15000);

            const separator = url.includes('?') ? '&' : '?';
            script.src = `${url}${separator}callback=${callbackName}`;
            document.head.appendChild(script);
        });
    }

    /**
     * Searches for songs on the iTunes Search API
     *
     * @param {string} name
     * @param {number} limit
     * @returns {Promise<Song[]>} an array of Song objects
     */
    async getSongInfos(name, limit = 12) {
        const country = this.getCountryCode().toLowerCase();
        const searchUrl = `https://itunes.apple.com/search?term=${encodeURIComponent(name)}&country=${encodeURIComponent(country)}&entity=song&limit=${limit}`;

        const result = await this.fetchJsonp(searchUrl);
        const tracks = result?.results || [];

        return tracks
            .filter((track) => track.trackName)
            .map((track) => new Song(track));
    }

    /**
     * Searches for song lyrics on lrclib
     *
     * @private
     * @param {string} artistName
     * @param {string} trackName
     * @returns {object} song lyrics object
     */
    async getSongLyrics(artistName, trackName) {
        const response = await fetch(
            `https://lrclib.net/api/search?q=${artistName} ${trackName}`,
            {
                method: 'GET',
            }
        );

        const result = await response.json();

        const filteredResult = result.filter(
            (data) =>
                data.trackName.toLowerCase().trim() ===
                trackName.toLowerCase().trim()
        );

        return filteredResult[0] ?? result[0] ?? null;
    }
}
