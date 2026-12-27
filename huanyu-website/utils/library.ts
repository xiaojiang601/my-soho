export const sections = [
 ['pumps','2','Hydraulic pumps','液压泵','Compare displacement, mounting flange and shaft geometry.','按排量、安装法兰和轴端尺寸核对型号。','For a replacement, photograph the nameplate and measure the pilot diameter, bolt spacing and shaft. Include the displacement and rotation viewed from the shaft end.','替换旧泵时，请提供铭牌照片、止口直径、螺栓孔距及轴端尺寸，并标明排量和从轴端观察的旋向。'],
 ['valves','4','Control valves','液压阀','Match the valve function, spool and port layout.','核对阀的功能、阀芯机能与油口布局。','Send the circuit symbol, port pattern and flow requirement. For a solenoid valve, include the coil label, connector type and voltage.','请提供液压图符、油口布局及流量要求。电磁阀还需提供线圈铭牌、插头类型和电压。'],
 ['power-units','5','Power units','液压动力单元','Specify motor power, tank layout and operating cycles.','确认电机功率、油箱布局和运行周期。','Describe the actuator, required flow and normal pressure for each operating step. Include available space, power supply and a circuit drawing if available.','请说明执行机构、各动作所需流量和正常压力，并提供安装空间、电源条件和已有的回路图。'],
 ['components','3','Components & spares','配件与备件','Identify mating surfaces, seals and connection threads.','确认配合面、密封形式与连接螺纹。','A photo of the complete assembly helps locate the part. Add a close-up with a scale, the machine model and any readable part number.','请拍摄总成及带尺寸参照的局部照片，并注明设备型号与可辨识的零件编号。']
] as const
export const guides = [
 ['applications/mining','Mining & quarry equipment','矿山与采石设备','For a replacement pump, identify the machine and the circuit it serves. Steering and conveyor drives on the same machine may use different pump configurations.','替换泵选型先明确设备及所在回路。同一台设备的转向和输送驱动可能使用不同配置。','Record the equipment model, ambient temperature range, operating hours and typical load. Include a photograph of the mounting face and port orientation.','记录设备型号、环境温度范围、工作时长和常用负载，并提供安装面和油口朝向照片。'],
 ['applications/mobile','Mobile machinery','移动机械','Start with the available installation envelope and drive interface. The same displacement can be supplied with several shaft and flange combinations.','先核对安装空间与驱动接口。同一排量可能对应多种轴端和法兰组合。','Include the drive speed range, shaft dimensions, flange pilot, ports and direction of rotation. Note the viewing direction on the drawing.','请注明驱动转速范围、轴端尺寸、法兰止口、油口及旋向，并在图纸上标明观察方向。'],
 ['applications/industrial','Industrial machinery','工业机械','For presses and production lines, describe the flow and pressure required at each step of the cycle.','压力机和生产线选型时，请分别说明每个动作的流量和压力要求。','List the duration of each step, time between cycles, power supply and space constraints. A circuit diagram helps identify the valves and pump controls.','列出各动作持续时间、循环间隔、电源及空间限制。回路图可帮助确认阀件和泵的控制方式。'],
 ['resources/gear-pump-replacement','How to identify a replacement gear pump','如何确认齿轮泵替换型号','A matching displacement alone does not establish interchangeability. Compare the shaft, flange, rotation and ports with the original drawing.','排量相同不足以判断能否互换。还要对照原图核查轴端、法兰、旋向和油口。','1. Record the full model code, including suffixes.\n2. Compare the pilot diameter, bolt centres and shaft profile.\n3. Confirm the rotation convention and port threads.\n4. Send both drawings for technical review before ordering.','1. 记录含后缀的完整型号。\n2. 核对止口直径、孔距和轴端形式。\n3. 确认旋向观察方向及油口螺纹。\n4. 下单前提交双方图纸进行技术复核。'],
 ['oem-solutions','OEM sourcing','OEM 配套','Start with a drawing revision and the machine interface.','请提供图纸版本和设备接口要求。','Include target quantities, packaging, marking and documentation requirements. Identify which dimensions must remain unchanged and which alternatives may be considered.','请注明需求数量、包装、标识与文件要求，区分必须保持的尺寸和可接受的替代方案。'],
 ['about-us','About Huanyu Global','关于寰宇国际','Huanyu Global is a trading company in Shanxi, China, focused on hydraulic pumps, valves, power units and replacement parts.','山西寰宇国际贸易有限公司专注液压泵、液压阀、液压动力单元和替换件的外贸业务。','We coordinate model identification, drawing review and quotations with supply partners. For a first inquiry, send a part number or nameplate photograph, quantity and destination country.','我们与供货伙伴协作，核对型号、图纸和报价。首次询价请附零件编号或铭牌照片、数量和目的国。']
] as const
export const mainPaths=['/','/products/','/applications/','/resources/',...sections.map(x=>'/range/'+x[0]+'/'),...guides.map(x=>'/'+x[0]+'/')]
export function family(p:any){
 const text=[p.facts.category,p.facts.productType,p.title,p.code].join(' ').toLowerCase()
 if(/valve|阀/.test(text))return 'valves'
 if(/power.unit|hpu|动力单元|液压站/.test(text))return 'power-units'
 if(/pump|泵/.test(text))return 'pumps'
 return 'components'
}
