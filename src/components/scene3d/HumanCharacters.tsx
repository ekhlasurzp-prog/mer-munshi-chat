  const passerInstances = useMemo(() => {
    return PASSER_DEFS.slice(0, 4).map((p) => ({ def: p, inst: buildForProfile(p.profile) }))
  }, [assets, textures])