  useEffect(() => {
    let dead = false
    let draco: DRACOLoader | null = null

    fetch('/models/characters/hero-male.glb', { method: 'HEAD' })
      .then((res) => {
        const ct = res.headers.get('content-type') || ''
        if (dead || !res.ok || ct.includes('text/html')) {
          if (!dead) onMissingModels([])
          return
        }
        const loader = new GLTFLoader()
        draco = new DRACOLoader()
        draco.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.7/')
        loader.setDRACOLoader(draco)

        const keys = [
          'hero-male',
          'hero-female',
          'male-1',
          'male-2',
          'male-3',
          'male-4',
          'female-1',
          'female-2',
          'female-3',
          'female-4',
        ]

        Promise.all(
          keys.map(
            (key) =>
              new Promise<[string, LoadedCharacter | null]>((resolve) => {
                loader.load(
                  `/models/characters/${key}.glb`,
                  (gltf: GLTF) => resolve([key, { scene: gltf.scene, animations: gltf.animations }]),
                  undefined,
                  () => resolve([key, null])
                )
              })
          )
        ).then((results) => {
          if (dead) return
          const loaded: Record<string, LoadedCharacter> = {}
          for (const [k, v] of results) {
            if (v) loaded[k] = v
          }
          onMissingModels([])
          setAssets(loaded)
        })
      })
      .catch(() => {
        if (!dead) onMissingModels([])
      })

    return () => {
      dead = true
      draco?.dispose()
    }
  }, [onMissingModels])