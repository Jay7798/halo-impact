export const UPGRADES = [
    {
        id: 'radius_1',
        name: '核心扩张 I',
        desc: '光环范围扩大 15%',
        apply: (p) => { p.haloRadius *= 1.15; }
    },
    {
        id: 'radius_2',
        name: '核心扩张 II',
        desc: '光环范围大幅扩大 25%',
        apply: (p) => { p.haloRadius *= 1.25; }
    },
    {
        id: 'damage_1',
        name: '超频模组 I',
        desc: '基础伤害提升 20%',
        apply: (p) => { p.haloDamage *= 1.2; }
    },
    {
        id: 'damage_2',
        name: '超频模组 II',
        desc: '基础伤害大幅提升 35%',
        apply: (p) => { p.haloDamage *= 1.35; }
    },
    {
        id: 'speed',
        name: '矢量推进',
        desc: '移动速度提升 10%',
        apply: (p) => { p.speed *= 1.1; }
    },
    {
        id: 'magnet',
        name: '磁力场发生器',
        desc: '拾取范围扩大 30%',
        apply: (p) => { p.magnetRadius *= 1.3; }
    },
    {
        id: 'firerate_1',
        name: '极速冷却 I',
        desc: '射击射速提升 15%',
        apply: (p) => { p.fireRate *= 0.85; }
    },
    {
        id: 'firerate_2',
        name: '极速冷却 II',
        desc: '射击射速大幅提升 25%',
        apply: (p) => { p.fireRate *= 0.75; }
    },
    {
        id: 'multishot',
        name: '分裂膛线',
        desc: '每次射击增加 1 枚子弹',
        apply: (p) => { p.projectileCount += 1; }
    },
    {
        id: 'dash_cool',
        name: '相位引擎',
        desc: '冲刺/后撤冷却时间减少 20%',
        apply: (p) => { p.dashCooldown *= 0.8; }
    },
    {
        id: 'max_hp',
        name: '纳米装甲',
        desc: '最大生命值提升 30 并回满',
        apply: (p) => { 
            p.maxHp += 30; 
            p.hp = p.maxHp; 
        }
    }
];