import kit, sets, scene
S=set()
for n in sets.BUILD: kit.PARTS.clear(); kit.NODES.clear(); sets.BUILD[n](); S|={p['mat'] for p in kit.PARTS}
kit.PARTS.clear(); sets.props(); P={p['mat'] for p in kit.PARTS}
print('missing',[m for m in S if m not in scene.M and m not in scene.GLASS]); print(sorted(S|P))
