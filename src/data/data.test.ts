// Read-only integrity checks on the verified data files. These never modify the data (CLAUDE.md rule 2);
// they catch a file that went missing or got corrupted on copy.
import { describe, expect, it } from 'vitest'
import evidenceFile from './evidence.json'
import metresFile from './metres.json'
import testVectors from './test-vectors.json'
import versesFile from './verses.json'

describe('metres.json', () => {
  const { metres } = metresFile

  it('has 18 metres with unique ids', () => {
    expect(metres).toHaveLength(18)
    expect(new Set(metres.map((metre) => metre.id)).size).toBe(metres.length)
  })

  it('gives every fixed metre an L/G pattern of the stated length', () => {
    for (const metre of metres) {
      if (metre.kind !== 'fixed') continue
      expect(metre.pattern, metre.id).toMatch(/^[LG]+$/)
      expect(metre.pattern?.length, metre.id).toBe(metre.syllables)
    }
  })

  it('has anuṣṭubh as the one rule-based metre', () => {
    const ruleMetres = metres.filter((metre) => metre.kind === 'rule')
    expect(ruleMetres.map((metre) => metre.id)).toEqual(['anustubh'])
  })
})

describe('verses.json', () => {
  it('has 8 verified verses', () => {
    const verified = versesFile.verses.filter((verse) => verse.verified)
    expect(verified).toHaveLength(8)
  })
})

describe('test-vectors.json', () => {
  it('has vectors for every Piṅgala procedure the prosody core implements', () => {
    expect(Object.keys(testVectors)).toEqual(
      expect.arrayContaining(['prastara', 'uddishta', 'nashta', 'meru']),
    )
  })
})

describe('evidence.json', () => {
  it('gives every claim a known status and at least one source', () => {
    for (const claim of evidenceFile.claims) {
      expect(['documented', 'commentator', 'modern'], claim.id).toContain(claim.status)
      expect(claim.sources.length, claim.id).toBeGreaterThan(0)
    }
  })
})
