/**
 * The customer app's tabs (Accueil / Ma carte / Infos) come from the café's layout:
 * each block goes in the tab of its category, in the café's order. Pure: no database.
 */
import { describe, expect, it } from 'vitest'
import { appTabs, type BlockInstance } from '#/lib/blocks'

const block = (type: BlockInstance['type'], variant = 'x'): BlockInstance => ({ id: type, type, variant })
const ids = (layout: BlockInstance[]) =>
  appTabs(layout).map((tab) => [tab.id, tab.blocks.map((b) => b.type)])

describe('appTabs', () => {
  it('sorts each block into its tab, keeping the café order inside a tab', () => {
    const layout = [
      block('hero'),
      block('about'),
      block('punchcard'),
      block('social'),
      block('news'),
      block('hours'),
      block('contact'),
    ]
    expect(ids(layout)).toEqual([
      ['accueil', ['hero', 'news']],
      ['carte', ['punchcard']],
      ['infos', ['about', 'social', 'hours', 'contact']],
    ])
  })

  it('a tab with nothing in it is not shown', () => {
    expect(ids([block('hero'), block('hours')])).toEqual([
      ['accueil', ['hero']],
      ['infos', ['hours']],
    ])
  })

  it('the tabs keep a fixed order, whatever the block order', () => {
    expect(ids([block('contact'), block('punchcard'), block('hero')]).map(([id]) => id)).toEqual([
      'accueil',
      'carte',
      'infos',
    ])
  })

  it('keeps each block exactly as stored (its variant too)', () => {
    const hero = block('hero', 'banner')
    expect(appTabs([hero])[0]).toMatchObject({ id: 'accueil', label: 'Accueil', blocks: [hero] })
  })

  it('a café with only its header has a single tab (the app shows no tab bar then)', () => {
    expect(appTabs([block('hero')])).toHaveLength(1)
  })
})
