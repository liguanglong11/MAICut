# 03 · MyBuild ↔ Blender 实际协同验证

**结论：确实打通了一条单向“MyBuild负责结构化导入/摆位 → GLB导出 → Blender接棒打光/相机/渲染”的路线；不是无缝往返。**

## 1. 路线 R1（实际执行，主路线）

1. **MyBuild**：载入Vena JSON（3.3MB）和同一 `luma_open.glb` GLB作为园区摆件（无额外自然语言、无额外桌子/树）。实际记录351个park摆件，LUMA名称`luma_open`，默认目标尺寸1.5m。
2. **MyBuild导出**：真实点击 `#btn-glb`；下载 `维纳乐园_园区规格.glb`。clean：**22,968,616B / 56.2s**。导出是全部网格+`extras['维纳乐园参数']`完整spec。
3. **Blender导入**：`bpy.ops.import_scene.gltf`，**23.18s** → 16,856 objects / 14,753 mesh。Mesh/材质多数匿名；0 camera、0 animation；24 images，1727材质级（dirty对照同一基础）。
4. **识别与局部保留**：按LUMA所在x[-15,-5],y[-4,6]范围保留附近 **65个mesh**，隐藏其余渲染（构建可保留完整数据）。
5. **Blender精修**：本轮新加 world深绿环境、3盏面积灯、相机（960×540，12samples，CPU）；**渲染6.03s**。
6. **成品**：`evidence/blender_render_mybuild_export_clean_960x540.png`。这是一张从MyBuild导出的真实场景（含LUMA）经Blender灯光渲染的结果。

**验证：**
- 原LUMA 39个prim的19种顶点数都在MyBuild导出GLB中存在（原始b64嵌入SHA与源文件一致，1,247,596B）。
- Blender导入后可找到按原bbox的几何与材质；原MyBuild本身也用该数据在公园中显示了43个LUMA mesh。
- MyBuild导出**不保留相机**，所以我们由Blender新建了相机；不是无损相机交接。
- MyBuild导出**不保留动画**（我们无动画可导）；Blender的24帧相机动画是本轮另做的能力证明，不属于MyBuild输出。
- MyBuild导出节点/材质多数匿名（节点14,411/16,856空名，材质1,569/1,727空名；0个节点名含luma/prop id）；Blender侧只能靠bbox/几何指纹识别，不是可追溯语义。
- 全程**没有反向写回MyBuild**。R2“Blender→GLB→MyBuild”已验证的是**原始Luma**的单素材导入；没有把Blender灯光/相机/动画回写。

## 2. 对照实验/失败路径

### 2.1 不干净的一次协同

我先在一次导出前用自然语言测了`把luma_open放大到2米并移到桌面上`。
- MyBuild返回1，却生成`桌子1`；随后`放3棵树`生成树1-3。导出GLB中**桌子+3棵树**也一起导出；Blender渲染时它们正好挡住LUMA（`evidence/blender_render_mybuild_export_960x540.png`）。
- 这不是渲染问题；是**规则NL误匹配污染场景，之后save/export把错误持久化的真实后果**。clean export（无这些命令）后正常。

### 2.2 原GLB与MyBuild导入数据完整性

- MyBuild导入LUMA：`数据.base64`解码后SHA=`64b2609b…`，与原 `luma_open.glb`相同，文件1,247,596B；**原始素材字节未丢**。
- 但“保留字节”≠“保留场景语义”：导入后一个prop 43个mesh都经world matrix烘平、每mesh只取首材质、节点名/层级丢失；Blender原盘导入是53对象（43mesh+10empty）/52 parented/10材质。

### 2.3 Blender→MyBuild（已做）

- 原 Blender/Visual三维场景导出的`luma_open.glb`，通过MAIBuild `#file`导入，成功成为GLB摆件。双方都读同一GLB；没有Blender相机/灯光/animation传递。

## 3. 什么被保留 / 丢了

| 项 | MyBuild→导出GLB→Blender 实测 | 结论 |
|---|---|---|
| LUMA几何 | 39prim的19种顶点数都在；bbox导入成功 | 保留（单件） |
| 原始尺寸/比例 | MyBuild自动把最长边归一到1.5m；Blender原为≈2.156m max | **不自动保留真实单位**；必须显式带原尺寸/可关闭归一 |
| 材料 | 原导入只取每mesh首材质；导出有1727材质块，节点名匿名 | 部分保留；需重链/重命名 |
| 节点/层级/名字 | MyBuild1 prop/43扁mesh；GLB节点/网格名多为空；Blender无LUMA名称 | **丢失语义**，只靠几何指纹 |
| 灯光/相机 | MyBuild导出0 camera/0 animation；1灯（Vena原有） | **丢失**；Blender必须重建 |
| 动画 |0 actions；MyBuild无时间轴 | 未交接；Blender侧可自建 |
| 世界/实时材质 | MyBuild用的实时材质与着色模型；Blender导入材质/24image，有基础PBR但需重建灯光 | 可重做但非等价渲染 |
| 场景/摆件参数 | extras里完整spec（全量参数、位置、名称） | 保留，但Blender不会自动识为语义对象 |

## 4. 协同是否优于单用其一

**在这个具体任务里，是合作>单独：**
- 单MyBuild：有场景/摆位与素材，但最终灯罩渲染有瑕疵、无棚拍布光；能做实时展示/规格。
- 单Blender：渲染/灯光可控（上一轮lookdev），但从零重现Vena的9栋/51房/1337摆件与其参数、场所语义要大量重编码。
- 合作：**MyBuild提供结构化场景与摆位+GLB完整数据；Blender只花23s导入、6s渲染一张可控灯光图**，得到比MyBuild WebGL更有质感的同一场景画面。前提是要接受一次导出/重新相机/灯光，并承认语义/相机/动画丢失。

## 5. 建议的协同契约（下一轮验证）

不要继续依赖“大GLB全场景+匿名节点+extras spec”的隐式耦合。建议跑一个小型 **Handoff Manifest**：
```json
{"source":"MAIBuild","project_revision":"...","asset_id":"luma-001",
 "source_glb_sha256":"64b2609b...","units":"m","original_bbox_m":[...],
 "placement":{"position_m":[-10,1,0.03],"rotation_deg":0,"scale":1.5},
 "scene_id":"C/1F/room2","lights":[],"cameras":[],"animation":null,
 "materials":[{"slot":0,"name":"...","override":null}]}
```
由MyBuild导出“按实体稳定ID的语义清单+原始资产”，Blender按清单import+放置+lookdev；渲染完成后把**相机/曝光/灯光预设**名回写（不反写几何/规格）。这需要BUILD/COOPERATE，不是当前已经具备。
