class DataFetcher {
    constructor() {
        /** @type {Promise<string> | null} */
        this.countryPromise = null;
    }

    /**
     * Resolves the user's 2-letter ISO country code, cached for the session
     * to minimize external requests. Falls back to browser locale or 'us'.
     *
     * @returns {Promise<string>}
     */
    getCountryCode() {
        if (this.countryPromise) {
            return this.countryPromise;
        }

        const cached = sessionStorage.getItem('lyricpost-country');
        if (cached) {
            this.countryPromise = Promise.resolve(cached);
            return this.countryPromise;
        }

        this.countryPromise = fetch('https://api.country.is/')
            .then((response) => {
                if (!response.ok) {
                    throw new Error(`Country lookup failed: ${response.status}`);
                }
                return response.json();
            })
            .then((data) => {
                const code = data?.country?.toLowerCase();
                if (!code || !/^[a-z]{2}$/.test(code)) {
                    throw new Error('Invalid country code in response');
                }
                sessionStorage.setItem('lyricpost-country', code);
                return code;
            })
            .catch(() => this.getBrowserCountryCode());

        return this.countryPromise;
    }

    /**
     * Extracts a 2-letter country code from the browser's locale, or 'us'.
     *
     * @returns {string}
     */
    getBrowserCountryCode() {
        try {
            const locale = new Intl.Locale(navigator.language);
            if (locale.region) {
                return locale.region.toLowerCase();
            }
        } catch {
            // Ignore malformed navigator.language
        }
        return 'us';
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
    async getSongInfos(name, limit = 6) {
        const country = await this.getCountryCode();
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
