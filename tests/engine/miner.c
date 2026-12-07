/*
 * A tiny multi-threaded SHA-256d nonce search, used only by
 * tests/engine/test_engine.py to mine one real difficulty-1 block through
 * the LoneStrike engine (ckpool). Python does the stratum side; this only grinds.
 *
 *   miner <80-byte header hex, nonce ignored> <target hex, big-endian> <threads> [nonces]
 *
 * Prints "FOUND <nonce as %08x, the way stratum submits it>" or "NONE" after
 * trying nonces 0 to nonces-1 (all 2^32 when not given), so a caller can move
 * to newer work between short runs, as a real miner does. The first 64 header
 * bytes are hashed once (midstate);
 * each nonce costs two SHA-256 compressions (OpenSSL uses SHA-NI where the
 * CPU has it).
 */
#define OPENSSL_SUPPRESS_DEPRECATED
#include <openssl/sha.h>
#include <pthread.h>
#include <stdatomic.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

static unsigned char hdr[80];
static unsigned char target_le[32];     /* target as a little-endian number */
static SHA256_CTX mid;
static int nthreads;
static uint64_t limit = 0x100000000ULL;  /* nonces tried: 0 .. limit-1 */
static atomic_int found;
static atomic_uint found_nonce;

static int hexval(char c) {
    if (c >= '0' && c <= '9') return c - '0';
    if (c >= 'a' && c <= 'f') return c - 'a' + 10;
    if (c >= 'A' && c <= 'F') return c - 'A' + 10;
    return -1;
}

static int unhex(const char *s, unsigned char *out, size_t n) {
    if (strlen(s) != 2 * n) return -1;
    for (size_t i = 0; i < n; i++) {
        int a = hexval(s[2 * i]), b = hexval(s[2 * i + 1]);
        if (a < 0 || b < 0) return -1;
        out[i] = (unsigned char)(a << 4 | b);
    }
    return 0;
}

/* h is a hash in internal byte order, i.e. a little-endian 256-bit number */
static int leq_target(const unsigned char h[32]) {
    for (int i = 31; i >= 0; i--) {
        if (h[i] < target_le[i]) return 1;
        if (h[i] > target_le[i]) return 0;
    }
    return 1;
}

static void *grind(void *arg) {
    uint64_t n = (uint64_t)(uintptr_t)arg;
    unsigned char tail[16], h1[32], h2[32];
    memcpy(tail, hdr + 64, 16);
    for (; n < limit; n += (uint64_t)nthreads) {
        if ((n & 0xfffff) < (uint64_t)nthreads && atomic_load(&found)) break;
        uint32_t v = (uint32_t)n;
        tail[12] = v & 0xff; tail[13] = (v >> 8) & 0xff;
        tail[14] = (v >> 16) & 0xff; tail[15] = (v >> 24) & 0xff;
        SHA256_CTX c = mid;
        SHA256_Update(&c, tail, 16);
        SHA256_Final(h1, &c);
        SHA256_Init(&c);
        SHA256_Update(&c, h1, 32);
        SHA256_Final(h2, &c);
        if (h2[31] == 0 && leq_target(h2)) {
            int expected = 0;
            if (atomic_compare_exchange_strong(&found, &expected, 1))
                atomic_store(&found_nonce, v);
            break;
        }
    }
    return NULL;
}

int main(int argc, char **argv) {
    unsigned char target_be[32];
    if ((argc != 4 && argc != 5) || unhex(argv[1], hdr, 80) || unhex(argv[2], target_be, 32)) {
        fprintf(stderr, "usage: miner <header80hex> <target64hex> <threads> [nonces]\n");
        return 2;
    }
    if (argc == 5) {
        unsigned long long l = strtoull(argv[4], NULL, 0);
        if (l >= 1 && l <= 0x100000000ULL) limit = l;
    }
    nthreads = atoi(argv[3]);
    if (nthreads < 1 || nthreads > 256) nthreads = 1;
    for (int i = 0; i < 32; i++) target_le[i] = target_be[31 - i];
    SHA256_Init(&mid);
    SHA256_Update(&mid, hdr, 64);
    pthread_t th[256];
    for (int t = 0; t < nthreads; t++)
        pthread_create(&th[t], NULL, grind, (void *)(uintptr_t)t);
    for (int t = 0; t < nthreads; t++)
        pthread_join(th[t], NULL);
    if (atomic_load(&found)) printf("FOUND %08x\n", atomic_load(&found_nonce));
    else printf("NONE\n");
    return 0;
}
