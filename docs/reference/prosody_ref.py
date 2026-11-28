"""Reference implementation used to generate and verify test vectors for the handoff.
Not app code: the app re-implements this in TypeScript (src/prosody)."""
import re, unicodedata
from math import comb

VOWELS_LONG = ['ā','ī','ū','ṝ','ḹ','ai','au','e','o']
VOWELS_SHORT = ['a','i','u','ṛ','ḷ']
VOWELS = sorted(VOWELS_LONG+VOWELS_SHORT, key=len, reverse=True)
CONS = sorted(['kh','gh','ch','jh','ṭh','ḍh','th','dh','ph','bh',
               'k','g','ṅ','c','j','ñ','ṭ','ḍ','ṇ','t','d','n','p','b','m',
               'y','r','l','v','ś','ṣ','s','h'], key=len, reverse=True)
MODS = ['ṃ','ṁ','ḥ']

def tokenize(text):
    t = unicodedata.normalize('NFC', text.lower())
    t = re.sub(r"[^a-zāīūṛṝḷḹṅñṭḍṇśṣṃṁḥ]", "", t)  # pada is a continuous stream
    out=[]; i=0
    while i < len(t):
        for kind, inv in (('V',VOWELS),('C',CONS),('M',MODS)):
            m = next((x for x in inv if t.startswith(x,i)), None)
            if m: out.append((kind,m)); i+=len(m); break
        else:
            raise ValueError(f"unknown char {t[i]!r} in {text!r}")
    return out

def syllabify(pada):
    """Split an IAST pada into syllables with weights.
    Returns list of dicts {text, weight} where weight is 'L' or 'G' (before the pada-final rule).
    Rules: a syllable is heavy (guru) if its vowel is long (ā ī ū ṝ ḹ e ai o au), if it carries
    anusvāra/visarga (ṃ ḥ), or if its vowel is followed by two or more consonants (a conjunct),
    counting across word boundaries. A single consonant between vowels starts the next syllable;
    with two or more, the first closes the current syllable."""
    toks = tokenize(pada)
    vidx = [i for i,(k,_) in enumerate(toks) if k == 'V']
    out = []
    for n, vi in enumerate(vidx):
        nxt_v = vidx[n+1] if n+1 < len(vidx) else len(toks)
        after = toks[vi+1:nxt_v]
        mods = [t for t in after if t[0] == 'M']
        cons = [t for t in after if t[0] == 'C']
        is_last = n+1 == len(vidx)
        heavy = toks[vi][1] in VOWELS_LONG or bool(mods) or len(cons) >= 2 or (is_last and len(cons) >= 1)
        # text: onset (consonants after previous coda) + vowel + mods + coda
        if n == 0:
            onset = toks[:vi]
        else:
            prev_after = [t for t in toks[vidx[n-1]+1:vi] if t[0] == 'C']
            onset = prev_after[1:] if len(prev_after) >= 2 else prev_after
        coda = cons[:1] if (len(cons) >= 2 and not is_last) else (cons if is_last else [])
        text = ''.join(t[1] for t in onset if t[0]=='C') + toks[vi][1] + ''.join(m[1] for m in mods) + ''.join(c[1] for c in coda)
        out.append({'text': text, 'weight': 'G' if heavy else 'L'})
    return out

def scan(pada, pada_final_guru=True):
    """Return the L/G string of a pada. The last syllable of a pada counts as guru."""
    w = [s['weight'] for s in syllabify(pada)]
    if pada_final_guru and w:
        w[-1] = 'G'
    return ''.join(w)

GANA = {'y':'LGG','m':'GGG','t':'GGL','r':'GLG','j':'LGL','bh':'GLL','n':'LLL','s':'LLG','g':'G','l':'L'}

def nashta(n,k):
    out=''
    for _ in range(n):
        if k%2==0: out+='L'; k//=2
        else: out+='G'; k=(k+1)//2
    return out

def uddishta(p):
    k=1
    for ch in reversed(p):
        k*=2
        if ch=='G': k-=1
    return k

def binary_value(p):  # L=1, G=0, least significant digit on the LEFT
    return sum((1<<i) for i,ch in enumerate(p) if ch=='L')

def prastara(n):
    return [nashta(n,k) for k in range(1,2**n+1)]

def matra_count(m):
    a,b=1,1
    for _ in range(m): a,b=b,a+b
    return a

def matra_patterns(m):
    if m==0: return ['']
    if m<0: return []
    return ['L'+x for x in matra_patterns(m-1)]+['G'+x for x in matra_patterns(m-2)]
