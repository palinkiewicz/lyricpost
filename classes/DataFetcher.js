class DataFetcher {
    constructor() {
        /** @type {string | null} */
        this.country = localStorage.getItem(COUNTRY_STORAGE_KEY) || null;
        /** @type {((code: string) => void) | null} */
        this.onCountryDetected = null;
        /** @type {Map<string, number>} */
        this.artistIdCache = new Map();
        /** @type {Map<string, object[]>} */
        this.artistTracksCache = new Map();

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
     * @param {number} timeoutMs
     * @returns {Promise<object>}
     */
    fetchJsonp(url, timeoutMs = 15000) {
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
            }, timeoutMs);

            const separator = url.includes('?') ? '&' : '?';
            script.src = `${url}${separator}callback=${callbackName}`;
            document.head.appendChild(script);
        });
    }

    /**
     * Normalizes text for accent-insensitive token matching (including Polish ł).
     *
     * @private
     * @param {string} value
     * @returns {string}
     */
    normalizeSearchText(value) {
        return (value || '')
            .toLowerCase()
            .replaceAll('ł', 'l')
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/\s+/g, ' ')
            .trim();
    }

    /**
     * Searches for songs on the iTunes Search API.
     *
     * Apple's /search?entity=song endpoint omits tracks marked explicit, so when
     * it doesn't yield a direct match we use lrclib + /search?entity=musicArtist
     * to identify the artist and fetch their catalog via /lookup?entity=song
     * (which still returns explicit tracks).
     *
     * @param {string} name
     * @param {number} limit
     * @returns {Promise<Song[]>} an array of Song objects
     */
    async getSongInfos(name, limit = 12) {
        const country = this.getCountryCode().toLowerCase();
        const encodedTerm = encodeURIComponent(name);
        const encodedCountry = encodeURIComponent(country);

        const songSearchUrl = `https://itunes.apple.com/search?term=${encodedTerm}&country=${encodedCountry}&entity=song&limit=${limit}`;

        const [songSettled, lrclibSettled] = await Promise.allSettled([
            this.fetchJsonp(songSearchUrl),
            this.searchLrclib({ q: name }),
        ]);

        if (songSettled.status === 'rejected' && lrclibSettled.status === 'rejected') {
            throw songSettled.reason;
        }

        const songResults = (songSettled.status === 'fulfilled'
            ? songSettled.value?.results || []
            : []
        ).filter((track) => track.trackName);

        const lrclibResults =
            lrclibSettled.status === 'fulfilled' ? lrclibSettled.value || [] : [];

        const tokens = this.normalizeSearchText(name)
            .split(/[\s\-_,.!?]+/)
            .filter(Boolean);

        const hasDirectTitleMatch = songResults.some((track) => {
            const trackNorm = this.normalizeSearchText(track.trackName);
            const artistNorm = this.normalizeSearchText(track.artistName);
            const allTokensMatch = tokens.every(
                (t) => trackNorm.includes(t) || artistNorm.includes(t)
            );
            const hasTitleToken = tokens.some((t) => trackNorm.includes(t));
            const matchesQueryArtist = tokens.some((t) => artistNorm.includes(t));
            return allTokensMatch && hasTitleToken && matchesQueryArtist;
        });

        let lookupTracks = [];
        if (!hasDirectTitleMatch) {
            const artistId = await this.resolveArtistId(
                name,
                lrclibResults,
                songResults,
                tokens,
                encodedCountry
            );
            if (artistId) {
                lookupTracks = await this.lookupArtistTracks(
                    artistId,
                    encodedCountry
                );
            }
        }

        const ranked = this.rankAndDedupeTracks(
            songResults,
            lookupTracks,
            tokens
        );

        return ranked.slice(0, limit).map((track) => new Song(track));
    }

    /**
     * Resolves the most likely iTunes artistId for a query using lrclib
     * candidates first, then falling back to iTunes musicArtist search.
     *
     * @private
     * @param {string} query
     * @param {object[]} lrclibResults
     * @param {object[]} songResults
     * @param {string[]} tokens
     * @param {string} encodedCountry
     * @returns {Promise<number | null>}
     */
    async resolveArtistId(query, lrclibResults, songResults, tokens, encodedCountry) {
        const candidateNames = this.extractCandidateArtists(
            lrclibResults,
            tokens
        );

        for (const artistName of candidateNames.slice(0, 2)) {
            const id = await this.searchArtistId(artistName, encodedCountry);
            if (id) {
                return id;
            }
        }

        const queryArtistId = await this.searchArtistId(query, encodedCountry);
        if (queryArtistId) {
            return queryArtistId;
        }

        return songResults[0]?.artistId || null;
    }

    /**
     * Extracts ranked unique primary artist names from lrclib search results.
     *
     * @private
     * @param {object[]} lrclibResults
     * @param {string[]} tokens
     * @returns {string[]}
     */
    extractCandidateArtists(lrclibResults, tokens) {
        const scored = new Map();

        lrclibResults.forEach((item, index) => {
            const rawArtist = (item.artistName || '').split(/[,&]/)[0].trim();
            const artistNorm = this.normalizeSearchText(rawArtist);
            if (!artistNorm) {
                return;
            }

            const trackNorm = this.normalizeSearchText(item.trackName);
            const artistHits = tokens.filter((t) => artistNorm.includes(t)).length;
            const titleHits = tokens.filter((t) => trackNorm.includes(t)).length;
            const combinedHits = tokens.filter(
                (t) => artistNorm.includes(t) || trackNorm.includes(t)
            ).length;

            const score = [combinedHits, artistHits, titleHits, -index];
            const existing = scored.get(artistNorm);
            if (!existing || this.compareScores(score, existing.score) > 0) {
                scored.set(artistNorm, { name: rawArtist, score });
            }
        });

        return [...scored.values()]
            .sort((a, b) => this.compareScores(b.score, a.score))
            .map((entry) => entry.name);
    }

    /**
     * Searches iTunes for a musicArtist ID by name, with in-memory caching.
     *
     * @private
     * @param {string} artistName
     * @param {string} encodedCountry
     * @returns {Promise<number | null>}
     */
    async searchArtistId(artistName, encodedCountry) {
        const cacheKey = `${encodedCountry}:${this.normalizeSearchText(artistName)}`;
        if (this.artistIdCache.has(cacheKey)) {
            return this.artistIdCache.get(cacheKey);
        }

        try {
            const result = await this.fetchJsonp(
                `https://itunes.apple.com/search?term=${encodeURIComponent(artistName)}&country=${encodedCountry}&entity=musicArtist&limit=1`,
                5000
            );
            const artistId = result?.results?.[0]?.artistId || null;
            if (artistId) {
                this.artistIdCache.set(cacheKey, artistId);
            }
            return artistId;
        } catch {
            return null;
        }
    }

    /**
     * Looks up tracks for a single artist, with in-memory caching.
     *
     * @private
     * @param {number|string} artistId
     * @param {string} encodedCountry
     * @returns {Promise<object[]>}
     */
    async lookupArtistTracks(artistId, encodedCountry) {
        const cacheKey = `${encodedCountry}:${artistId}`;
        if (this.artistTracksCache.has(cacheKey)) {
            return this.artistTracksCache.get(cacheKey);
        }

        try {
            const result = await this.fetchJsonp(
                `https://itunes.apple.com/lookup?id=${encodeURIComponent(artistId)}&country=${encodedCountry}&entity=song&limit=200`,
                5000
            );
            const tracks = (result?.results || []).filter(
                (item) => item.wrapperType === 'track' && item.trackName
            );
            this.artistTracksCache.set(cacheKey, tracks);
            return tracks;
        } catch {
            return [];
        }
    }

    /**
     * Merges, deduplicates, and ranks song search + artist lookup tracks
     * against the normalized query tokens.
     *
     * @private
     * @param {object[]} songResults
     * @param {object[]} lookupTracks
     * @param {string[]} tokens
     * @returns {object[]}
     */
    rankAndDedupeTracks(songResults, lookupTracks, tokens) {
        const candidates = [
            ...songResults.map((track) => ({ track, fromLookup: false })),
            ...lookupTracks.map((track) => ({ track, fromLookup: true })),
        ];

        const deduped = new Map();
        candidates.forEach(({ track, fromLookup }, index) => {
            const trackNorm = this.normalizeSearchText(track.trackName);
            const artistNorm = this.normalizeSearchText(track.artistName);

            const artistHits = tokens.filter((t) => artistNorm.includes(t)).length;
            const titleHits = tokens.filter((t) => trackNorm.includes(t)).length;
            const combinedHits = tokens.filter(
                (t) => trackNorm.includes(t) || artistNorm.includes(t)
            ).length;

            const isArtistOnlyQuery =
                tokens.length > 0 && artistHits === tokens.length;

            if (fromLookup && titleHits === 0 && !isArtistOnlyQuery) {
                return;
            }

            const key = `${artistNorm}::${trackNorm}`;
            const isExplicit = track.trackExplicitness === 'explicit' ? 1 : 0;
            const exactArtistMatch =
                isArtistOnlyQuery && artistNorm === tokens.join(' ') ? 1 : 0;

            const score = [
                combinedHits,
                artistHits > 0 ? 1 : 0,
                exactArtistMatch,
                isExplicit,
                -index,
            ];

            const existing = deduped.get(key);
            if (!existing || this.compareScores(score, existing.score) > 0) {
                deduped.set(key, { track, score });
            }
        });

        return [...deduped.values()]
            .sort((a, b) => this.compareScores(b.score, a.score))
            .map((entry) => entry.track);
    }

    /**
     * Compares two numeric score tuples lexicographically.
     *
     * @private
     * @param {number[]} a
     * @param {number[]} b
     * @returns {number}
     */
    compareScores(a, b) {
        for (let i = 0; i < a.length; i++) {
            if (a[i] !== b[i]) {
                return a[i] - b[i];
            }
        }
        return 0;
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
        // Structured search first: it matches artist and title separately, so
        // names containing "&", "#", "+" etc. no longer derail the query.
        let results = await this.searchLrclib({
            track_name: trackName,
            artist_name: artistName,
        });

        if (results.length === 0) {
            results = await this.searchLrclib({
                q: `${artistName} ${trackName}`,
            });
        }

        const normalize = (value) => (value ?? '').toLowerCase().trim();

        // Skip instrumental / empty entries, which have no lyrics to show.
        const withLyrics = results.filter(
            (data) => data.syncedLyrics || data.plainLyrics
        );
        const titleMatches = withLyrics.filter(
            (data) => normalize(data.trackName) === normalize(trackName)
        );
        const fullMatches = titleMatches.filter(
            (data) => normalize(data.artistName) === normalize(artistName)
        );
        const candidates =
            [fullMatches, titleMatches].find((list) => list.length > 0) ??
            withLyrics;

        return (
            candidates.find((data) => data.syncedLyrics) ??
            candidates[0] ??
            null
        );
    }

    /**
     * Calls lrclib's search endpoint with properly encoded query parameters.
     *
     * @private
     * @param {Record<string, string>} params
     * @returns {Promise<object[]>}
     */
    async searchLrclib(params) {
        const query = new URLSearchParams(params).toString();
        const response = await fetch(`https://lrclib.net/api/search?${query}`);

        if (!response.ok) {
            throw new Error(`lrclib search failed: ${response.status}`);
        }

        const result = await response.json();
        return Array.isArray(result) ? result : [];
    }
}
