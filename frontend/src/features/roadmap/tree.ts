import { colours, type PathDetail } from '../../lib/paths'

export interface Node {
  id: string; label: string; depth: number; colour: string; children: Node[]
  /** Only the smallest topics can be ticked. */
  itemKey?: string
  keys: string[]
}
export interface Placed { node: Node; x: number; y: number; width: number; parent?: Placed }

export function buildTree(path: PathDetail): Node {
  const phases = path.phases.map((phase, p): Node => {
    const colour = colours[p % colours.length]
    const topics = phase.topics.map((topic, t): Node => {
      const items = topic.items.map((item): Node => (
        { id: item.key, itemKey: item.key, label: item.name, depth: 3, colour, children: [], keys: [item.key] }))
      return { id: `${p}.${t}`, label: topic.name, depth: 2, colour, children: items, keys: items.flatMap((i) => i.keys) }
    })
    return { id: `${p}`, label: phase.name, depth: 1, colour, children: topics, keys: topics.flatMap((t) => t.keys) }
  })
  return { id: 'root', label: path.name, depth: 0, colour: colours[0], children: phases, keys: phases.flatMap((p) => p.keys) }
}

const ROW = 40
const widthOf = (node: Node) =>
  node.depth === 0 ? Math.max(180, node.label.length * 12 + 48) : node.label.length * (node.depth === 1 ? 9.6 : 8.6) + (node.itemKey ? 28 : 8)

/** Leaves stack downwards; every parent sits in the middle of its open children. */
export function layout(root: Node, open: Set<string>): Placed[] {
  const placed: Placed[] = []
  let row = 0
  const walk = (node: Node, x: number, parent?: Placed): Placed => {
    const self: Placed = { node, x, y: 0, width: widthOf(node), parent }
    placed.push(self)
    const kids = open.has(node.id) ? node.children : []
    const below = kids.map((child) => walk(child, x + self.width + 80, self))
    if (below.length) self.y = (below[0].y + below[below.length - 1].y) / 2
    else self.y = row++ * ROW + (node.depth === 1 ? 4 : 0)
    return self
  }
  walk(root, 0)
  return placed
}