-- Traducao para o ingles dos treinamentos cadastrados (certificado bilingue). Gerado em 03/12/2026.
-- Rodar no SQL Editor do Supabase, depois da migracao 20261112000025_english_fields.sql.
-- So preenche campos em ingles VAZIOS: nao sobrescreve o que a equipe ja escreveu no painel.
-- Referencia tecnica em ingles fica vazia quando so tem codigos de norma (sai uma vez no certificado, com rotulo bilingue).
begin;

-- almoxarifado
update public.courses set
  name_en = case when name_en = '' then $t$Warehouse Management$t$ else name_en end,
  syllabus_en = case when syllabus_en = '' then $t$<p>Introduction; duties of the warehouse keeper; storage systems (NBR 15524); performance indicators; warehouse organization; material flow; receiving of materials; storage of materials; inventory control; physical inventory of materials; shipping of materials; packaging and labeling of materials; internal material handling; supplier management; purchasing of materials; price quotation; applied technology. Total workload: 20 h.</p>$t$ else syllabus_en end
where slug = 'almoxarifado';

-- basico-de-primeiros-socorros-cpso-16h
update public.courses set
  name_en = case when name_en = '' then $t$Basic First Aid (CPSO)$t$ else name_en end,
  syllabus_en = case when syllabus_en = '' then $t$<p>Introduction; definition/objective; initial assessment; primary survey, secondary survey, bioprotection; protective equipment; approaching the injured person; cervical spine immobilization; assessment of the level of consciousness; basic life support; bleeding; burns; fainting; seizures; orthopedic trauma injuries; shock; electric shock; techniques for removing and transporting injured persons; cardiopulmonary resuscitation (CPR) techniques; use of the Automated External Defibrillator (AED); pre-hospital care techniques. The document must be signed by a qualified health professional (physician or nurse) or by a professional with proven proficiency in Basic Life Support (BLS).</p>$t$ else syllabus_en end
where slug = 'basico-de-primeiros-socorros-cpso-16h';

-- caldeireiro-industrial
update public.courses set
  name_en = case when name_en = '' then $t$Industrial Boilermaker$t$ else name_en end,
  syllabus_en = case when syllabus_en = '' then $t$<p><strong>BOILERMAKING TECHNOLOGY</strong></p><ul><li><p>Cutting machines and tools;</p></li><li><p>Forming;</p></li><li><p>Technical standards;</p></li><li><p>Profiles;</p></li><li><p>Plates;</p></li><li><p>Carbon steel;</p></li><li><p>Stainless steel;</p></li><li><p>Welding metallurgy;</p></li><li><p>Corrosion;</p></li><li><p>Heat treatment;</p></li><li><p>Materials testing;</p></li><li><p>Tools;</p></li><li><p>Instruments;</p></li><li><p>Fasteners;</p></li><li><p>Piping;</p></li><li><p>Part preparation;</p></li><li><p>Pressure vessels and components;</p></li><li><p>Reactors and towers.</p></li></ul><p><strong>STRUCTURE AND FLANGE ASSEMBLY, TECHNICAL DRAWING IN BOILERMAKING, PIPING DRAWING</strong></p><ul><li><p>Plate rolling: cone, cylindrical part;</p></li><li><p>Fabrication of angle flanges;</p></li><li><p>Forming of tubes and profiles in the plate roll;</p></li><li><p>Abrasive cutting machine;</p></li><li><p>Universal cutting machine;</p></li><li><p>Bench shears;</p></li><li><p>Guillotine shears;</p></li><li><p>Manual oxy-fuel cutting;</p></li><li><p>Hot bending of bars;</p></li><li><p>Bending in the hydraulic press brake;</p></li><li><p>Plate straightening;</p></li><li><p>Circumference division;</p></li><li><p>Hot folding of bars;</p></li><li><p>Manual bending of thin plate;</p></li><li><p>Part bending in the hydraulic press brake;</p></li><li><p>Stamping; drill press;</p></li><li><p>Filing: thin material and parallel surface;</p></li><li><p>Assembly of sets;</p></li><li><p>Assembly and leveling with optical level;</p></li><li><p>Assembly of square flange from flat bar;</p></li><li><p>Intersection assembly with clinometer;</p></li><li><p>Tack welding by the various welding processes;</p></li><li><p>Fillet joint preparation.</p></li></ul>$t$ else syllabus_en end
where slug = 'caldeireiro-industrial';

-- curso-tec-mecanica
update public.courses set
  name_en = case when name_en = '' then $t$Mechanical Technician Course$t$ else name_en end
where slug = 'curso-tec-mecanica';

-- curso-tecnico-em-eletrotecnica
update public.courses set
  name_en = case when name_en = '' then $t$Electrotechnical Technician Course$t$ else name_en end
where slug = 'curso-tecnico-em-eletrotecnica';

-- curso-tecnico-em-enfermagem
update public.courses set
  name_en = case when name_en = '' then $t$Nursing Technician Course$t$ else name_en end
where slug = 'curso-tecnico-em-enfermagem';

-- curso-tecnico-em-logistica
update public.courses set
  name_en = case when name_en = '' then $t$Logistics Technician Course$t$ else name_en end
where slug = 'curso-tecnico-em-logistica';

-- curso-tecnico-em-seguranca-do-trabalho
update public.courses set
  name_en = case when name_en = '' then $t$Occupational Safety Technician Course$t$ else name_en end
where slug = 'curso-tecnico-em-seguranca-do-trabalho';

-- montador-de-andaime
update public.courses set
  name_en = case when name_en = '' then $t$Scaffold Erector$t$ else name_en end,
  syllabus_en = case when syllabus_en = '' then $t$<p>Objective; regulatory standards applicable to work at height; interpersonal relations and citizenship; education and the environment; review of the decimal metric system; basic concepts of quality and productivity; occupational hygiene; occupational safety; ABNT NBR 6494 Scaffolding Safety; NR-18; work at height, basic procedures; tubular scaffolding and its definitions; inspection of materials; types of scaffolding; tubular elements and accessories; scaffolding quality; system scaffolding (Elite, Kibloc, Modex, Multicrab and others); work platform, planking and access; reading and interpretation of scaffolding designs; tools used; tubular scaffolding structure; load handling and lifting of materials; planning and execution of scaffolding erection. Theory 20 h, practice 20 h. Technical reference: NR-18 and NR-34.</p>$t$ else syllabus_en end
where slug = 'montador-de-andaime';

-- montagem-de-andaime
update public.courses set
  name_en = case when name_en = '' then $t$Scaffolding Erection$t$ else name_en end,
  syllabus_en = case when syllabus_en = '' then $t$<p>Objective; Regulatory standards applicable to work at height; Interpersonal Relations and Citizenship; Education and the Environment; Review of the Decimal Metric System; Basic Concepts of Quality and Productivity; Occupational Hygiene; Occupational Safety; ABNT NBR 6494 Standard - Scaffolding Safety; Regulatory Standard of Ordinance 3.214 - NR-18 - Working Conditions and Environment in the Construction Industry; Work at Height - Basic Procedures; Tubular Scaffolding; Tubular Scaffolding Definitions - ABNT 6494; Inspection of Materials; Types of Scaffolding; Tubular Elements; Scaffolding Quality; Tubular Accessories; System Scaffolding (Elite, Kibloc, Modex, Multicrab and Others); Work Platform, Planking and Access; Reading and Interpretation of Scaffolding Designs; Tools Used; Tubular Scaffolding Structure; Load Handling - Lifting of Materials; Planning and Execution of Scaffolding Erection.</p>$t$ else syllabus_en end
where slug = 'montagem-de-andaime';

-- movimentacao-de-cargas
update public.courses set
  name_en = case when name_en = '' then $t$Load Handling (AMC / Roustabout)$t$ else name_en end,
  syllabus_en = case when syllabus_en = '' then $t$<p>Module I, Social Responsibility and Personal Safety (12 h): introduction; getting to know the offshore sector; social responsibility and human relations on board; occupational safety on board; basics of environmental protection; pollution prevention and inspection (MARPOL).</p><p>Module II, Handling of Chemical Products (4 h): hazardous products; safety data sheet (FISPQ/SDS); storage, labeling and handling recommendations; transport and classification of hazardous products.</p><p>Module III, Load Handling (20 h): basic concepts; general considerations (lashing, lifting accessories, steel wire ropes, etc.); load capacity tables and lifting angles; operation (hazardous loads, small parts, tubes, profiles, plates, shafts, etc.); signals and communication; safety in load handling; occupational accidents and their prevention; collective and personal protective equipment; applicable provisions of the regulatory standards; lifting equipment (types, inspection of equipment and accessories); special risk situations (proximity to energized power lines, adverse weather conditions, among others); workstation ergonomics.</p><p>Module IV, Practice (4 h). Total workload: 40 h.</p>$t$ else syllabus_en end,
  technical_reference_en = case when technical_reference_en = '' then $t$NR - 5; NR - 6; NR 10; NR 11; NR 12; NR 17; NR 34.10.21 /22 Annex I item 2 - 3 NR 37 (37.20.3.2.1 Annex VI - 37.20.3.2.2; NBR 11.436 / NBR 13.541 / NBR 15.637 1 - 2 / NBR 11.900 / NBR 13.545 / NBR 12.176 / NBR 13.542 / NBR 4.309 / Decree 96.044/88 / NBR 14.725 / NBR 7.503 / NBR 7.160 / NBR 7.161 / NBR 10.070 / NBR 10.014 / NBR 10015 / API - RP - 2 - D. Petrobras standards: PE - 1PBR - 00208 – E&P Load Handling Manual (MS) - (and its revisions). N - 1930 PE - 1PBR - 00223 – MS - Load Handling (and its revisions). N - 2170 PE - 1PBR - 00224 – MS - Load Handling - Cranes (and its revisions). N - 2566 PE - 3UBC - 02338 – UO - BC Load Handling Manual - (and its revisions).$t$ else technical_reference_en end
where slug = 'movimentacao-de-cargas';

-- nr-26-seguranca-no-manuseio-de-produtos-quimicos-e-sinalizacao-de-seguranca
update public.courses set
  name_en = case when name_en = '' then $t$NR-26 Safety in Handling Chemical Products and Safety Signage$t$ else name_en end,
  syllabus_en = case when syllabus_en = '' then $t$<p>Safety signage; color in occupational safety; classification, precautionary labeling and Safety Data Sheet (SDS); hazards, risks, preventive measures for safe use and procedures for responding to emergencies involving chemical products. Objective: to guide participants on the importance of knowing how to interpret chemical product labels, and to present the hazards, risks, preventive measures for safe use and procedures for responding to emergencies involving chemical products.</p>$t$ else syllabus_en end
where slug = 'nr-26-seguranca-no-manuseio-de-produtos-quimicos-e-sinalizacao-de-seguranca';

-- nr-10
update public.courses set
  name_en = case when name_en = '' then $t$NR-10 Safety in Electrical Installations and Services$t$ else name_en end,
  syllabus_en = case when syllabus_en = '' then $t$<p>Minimum program:</p><ol><li><p>Introduction to electrical safety.</p></li><li><p>Risks in electrical installations and services: a) electric shock, mechanisms and effects; b) electric arcs, burns and falls; c) electromagnetic fields.</p></li><li><p>Risk analysis techniques.</p></li><li><p>Electrical risk control measures: a) de-energization; b) earthing: functional (TN / TT / IT), protective and temporary; c) equipotential bonding; d) automatic disconnection of supply; e) residual current devices; f) extra-low voltage; g) barriers and enclosures; h) lockout and impediments; i) obstacles and screens; j) insulation of live parts; k) double or reinforced insulation; l) placing out of reach; m) electrical separation.</p></li><li><p>Brazilian technical standards (ABNT NBR): NBR 5410, NBR 14039 and others.</p></li><li><p>Ministry of Labor (MTE) regulations: a) NRs; b) NR-10 (Safety in Electrical Installations and Services); c) qualification, licensing, training and authorization.</p></li><li><p>Collective protective equipment.</p></li><li><p>Personal protective equipment.</p></li><li><p>Work routines and procedures: a) de-energized installations; b) release for services; c) signage; d) inspection of areas, services, tools and equipment.</p></li><li><p>Documentation of electrical installations.</p></li><li><p>Additional risks: a) height; b) confined environments; c) hazardous (classified) areas; d) humidity; e) atmospheric conditions.</p></li></ol>$t$ else syllabus_en end,
  technical_reference_en = case when technical_reference_en = '' then $t$NR 06, NR 10, ABNT NBR IEC 60079; ABNT NBR IEC 61892-7; NBR 5410; NBR 14039 - Blended learning.$t$ else technical_reference_en end
where slug = 'nr-10';

-- nr-12
update public.courses set
  name_en = case when name_en = '' then $t$NR-12 Training on Machinery and Equipment$t$ else name_en end,
  syllabus_en = case when syllabus_en = '' then $t$<p>Cutting and grinding equipment; accessories (guards, cutting discs, grinding discs, wire brushes, grinders, sandpaper and others); safety system; physical protection against sparks; electrical protection (panels, circuit breakers and power cables); PPE and CPE; description and identification of the risks associated with each machine and piece of equipment and their specific safeguards; how the safeguards work, and how and why they must be used; how and under what circumstances a safeguard may be removed; what to do if a safeguard has been damaged or has lost its function; safety principles for using the machine or equipment; safety against mechanical, electrical and other relevant risks; safe work method; work permit; lockout system during inspection, cleaning, lubrication and maintenance; completion of the operational checklist; identification of moving, fixed and interconnected parts; identification of risks in the operating zone; recognition of the safety measures existing on the equipment. Theory 6 h, practice 2 h. Technical reference: NR-12.</p>$t$ else syllabus_en end,
  technical_reference_en = case when technical_reference_en = '' then $t$NR 06; NR 10; NR 12 and NR 34$t$ else technical_reference_en end
where slug = 'nr-12';

-- nr-18
update public.courses set
  name_en = case when name_en = '' then $t$NR-18 Training in Safety Procedures in Industry$t$ else name_en end,
  syllabus_en = case when syllabus_en = '' then $t$<p>Objective; regulatory standards applicable to work at height; interpersonal relations and citizenship; education and the environment; review of the decimal metric system; basic concepts of quality and productivity; occupational hygiene; occupational safety; ABNT NBR 6494 Scaffolding Safety; NR-18 Working Conditions and Environment in the Construction Industry; work at height, basic procedures; tubular scaffolding and its definitions; inspection of materials; types of scaffolding; tubular elements and accessories; scaffolding quality; system scaffolding (Elite, Kibloc, Modex, Multicrab and others); work platform, planking and access; reading and interpretation of scaffolding designs; tools used; tubular scaffolding structure; load handling and lifting of materials; planning and execution of scaffolding erection. Theory 8 h, practice 8 h. Technical reference: NR-18.</p>$t$ else syllabus_en end
where slug = 'nr-18';

-- nr-33
update public.courses set
  name_en = case when name_en = '' then $t$NR-33 Training in Safety and Health for Workers in Confined Spaces$t$ else name_en end,
  syllabus_en = case when syllabus_en = '' then $t$<ol><li><p>Use of the Entry and Work Permit (PET);</p></li><li><p>Emergency and evacuation procedure, responsibilities and obligations of the worker involved;</p></li><li><p>Definitions;</p></li><li><p>Hazard recognition, assessment and control;</p></li><li><p>Operation of the equipment used;</p></li><li><p>Procedures and use of the PET;</p></li><li><p>Basics of rescue and first aid;</p></li><li><p>Identification of confined spaces: tanks, vessels, columns, galleries, inspection chambers, reservoirs, pipelines, among others;</p></li><li><p>Criteria for selection and use of equipment for risk control and safe practices in confined spaces;</p></li><li><p>Occupational safety and health legislation, respiratory protection program, hazardous (classified) areas and rescue operations;</p></li><li><p>Control measures for physical, chemical, biological, ergonomic and accident risks;</p></li><li><p>Monitoring, isolation of energy sources, exhaust and dilution ventilation, purging, communication, PPE and collective protection;</p></li><li><p>Duties and responsibilities of the company, the attendant, workers and supervisors.</p></li></ol><p>Total workload: 16 h. Technical reference: NR-33.</p><p>TYPES OF CONFINED SPACES: Tanks, Equipment; Vessels, Ducts, Pipelines, Water Tanks, Galleries, Junction Boxes, Ship Holds, Columns, Engine Rooms, Pump Rooms, Separators (SS), Towers (TO), Heat Exchangers, Effluent Tanks and Treatment Plants, Caissons, Furnaces, Slop Tanks, Glycol Towers.</p><p>Activities carried out inside the confined space: Industrial Painting, Boilermaking, Welding, Hot Work; Inspection Activities (all types); Scaffolding Erection and Dismantling; Hydrojetting; Delineation; Scanning; Rescue. Load handling in general, industrial cleaning and composition of emergency control teams in confined spaces, etc.</p>$t$ else syllabus_en end,
  technical_reference_en = case when technical_reference_en = '' then $t$NR-33; NBR 16577 and OSHA 29 CFR 1910.146$t$ else technical_reference_en end
where slug = 'nr-33';

-- nr-33-supervisao-seguranca-e-saude-de-trabalhadores-em-espacos-confinados
update public.courses set
  name_en = case when name_en = '' then $t$NR-33 Supervisor Training in Safety and Health for Workers in Confined Spaces$t$ else name_en end,
  syllabus_en = case when syllabus_en = '' then $t$<ol><li><p>Use of the Entry and Work Permit (PET);</p></li><li><p>Emergency and evacuation procedure, responsibilities and obligations of the worker involved;</p></li><li><p>Definitions;</p></li><li><p>Hazard recognition, assessment and control;</p></li><li><p>Operation of the equipment used;</p></li><li><p>Procedures and use of the Entry and Work Permit;</p></li><li><p>Basics of rescue and first aid;</p></li><li><p>Identification of confined spaces: tanks, vessels, columns, galleries, inspection chambers, reservoirs, pipelines, among others;</p></li><li><p>Criteria for selection and use of equipment for risk control; knowledge of safe practices in confined spaces;</p></li><li><p>Occupational safety and health legislation; respiratory protection program, hazardous (classified) areas and rescue operations;</p></li><li><p>Control measures: physical, chemical, biological, ergonomic and accident risks;</p></li><li><p>Monitoring, isolation of energy sources, exhaust and dilution ventilation techniques, purging, communication, use of personal protective equipment and collective protection, air directing devices;</p></li><li><p>Duties and responsibilities of the company, the attendant, workers and supervisors; legislation and regulations;</p></li><li><p>Legislation and other requirements; hazard identification, assessment and control;</p></li><li><p>Confined space entry procedures (PET);</p></li><li><p>Entry and Work Permit;</p></li><li><p>Risk analysis techniques;</p></li><li><p>Hazard recognition, assessment and control;</p></li><li><p>Operation of the equipment used;</p></li><li><p>Additional risks in confined spaces;</p></li><li><p>Personal protective equipment;</p></li><li><p>Collective protective equipment;</p></li><li><p>Work routines and procedures, maintenance, repair, cleaning and inspection activities, support to rescue operations, rescue in tanks.</p></li></ol>$t$ else syllabus_en end,
  technical_reference_en = case when technical_reference_en = '' then $t$NR-33; NBR 16577, NBR 16710 and OSHA 29 CFR 1910.146$t$ else technical_reference_en end
where slug = 'nr-33-supervisao-seguranca-e-saude-de-trabalhadores-em-espacos-confinados';

-- nr-34
update public.courses set
  name_en = case when name_en = '' then $t$NR-34 Hot Work Fire Watch$t$ else name_en end,
  syllabus_en = case when syllabus_en = '' then $t$<p>Classes of fire; extinguishing methods; types of firefighting equipment; alarm and communication systems; escape routes; personal and collective protective equipment; fire prevention and firefighting practices. Theory 4 h, practice 4 h. Technical reference: NR-34.1.</p>$t$ else syllabus_en end
where slug = 'nr-34';

-- nr-35
update public.courses set
  name_en = case when name_en = '' then $t$NR-35 Work at Height$t$ else name_en end,
  syllabus_en = case when syllabus_en = '' then $t$<p>Objective; regulatory standards applicable to work at height; risk analysis and impeding conditions; potential risks of work at height and protection and control measures; collective protection systems, equipment and procedures; personal protective equipment for work at height (selection, inspection, care and limitations of use); typical accidents in work at height; conduct in emergency situations, including technical basics of rescue and first aid. Theory 4 h, practice 4 h. Technical reference: NR-06, NR-18, NR-34 and NR-35.</p>$t$ else syllabus_en end
where slug = 'nr-35';

-- nr-37
update public.courses set
  name_en = case when name_en = '' then $t$NR-37 Safety and Health on Oil Platforms$t$ else name_en end,
  syllabus_en = case when syllabus_en = '' then $t$<p>a) means and procedures for accessing the platform; b) working conditions and environment; c) combustible and flammable substances present on board: characteristics, properties, hazards and risks; d) hazardous (classified) areas, ignition sources and their control; e) environmental risks in the platform area; f) safety measures available to control operational risks on board; g) other risks inherent to the workers' specific activities and the respective control and elimination measures; h) psychosocial risks arising from various stressors, such as extended working hours, shift work and night work; i) radiological risks of industrial or natural origin, where present; j) hazardous chemicals and explosives stored and handled on board; k) Safety Data Sheet for Chemical Products (FISPQ/SDS); l) Collective Protective Equipment (CPE); m) Personal Protective Equipment (PPE); n) procedures to be adopted in emergency situations. Workload: 6 theoretical hours. Technical reference: NR-37.9.6.3.</p>$t$ else syllabus_en end
where slug = 'nr-37';

-- pintura-industrial-n1
update public.courses set
  name_en = case when name_en = '' then $t$Building Painting$t$ else name_en end,
  syllabus_en = case when syllabus_en = '' then $t$<p>a) mathematics applied to painting; b) Quality, Health, Environment and Occupational Safety (QHSE); c) corrosion; d) fundamentals of industrial painting; e) professional competencies; f) paints; g) paint films; h) painting systems; i) visual inspection of the surface before and after preparation; j) surface preparation (chemical, manual and mechanical cleaning); k) weather conditions for industrial painting; l) technical standards for industrial painting; m) paint preparation; n) application of the painting system and technical standards; o) paint application by roller and brush; p) wet film thickness measurement; q) touch-up of the painting system; r) quality control of the painting system application (hold points); s) failures and defects in roller and brush application; t) basics of the film adhesion test and of the discontinuity (holiday) test of the painting system. Theory 160 h, practice 40 h. Technical reference: NBR 16378.</p>$t$ else syllabus_en end
where slug = 'pintura-industrial-n1';

-- resgate-tecnico-em-altura-operacional
update public.courses set
  name_en = case when name_en = '' then $t$Technical Rescue at Height - Operational$t$ else name_en end,
  syllabus_en = case when syllabus_en = '' then $t$<ol><li><p>Vertical victim movement techniques using pre-assembled, pre-engineered or automatic rescue and evacuation systems.</p></li><li><p>Vertical victim movement techniques at height or in confined spaces using simple mechanical advantage systems.</p></li><li><p>Basic stretcher handling techniques: vertical, horizontal and on the ground.</p></li><li><p>Basic rope progression techniques: ascent and descent (NBR 16710).</p></li><li><p>Technical factors affecting the efficiency of a rope rescue in a confined space, such as performance, speed, reach, duration, weather conditions, environmental conditions of the confined space and rescuer characteristics.</p></li><li><p>Techniques for using respiratory protective equipment in rescue.</p></li><li><p>Assembly and operation of simple mechanical advantage systems (block).</p></li><li><p>Pre-use and periodic inspections of the individual and collective rescue equipment used.</p></li><li><p>Identification of operational readiness or damage conditions.</p></li><li><p>Wear criteria for rejecting equipment that has failed inspection, according to the manufacturers' guidance.</p></li><li><p>Methods for cleaning, storing and transporting rescue equipment.</p></li><li><p>Concept of the impact force generated by arresting a fall from height.</p></li><li><p>Concept of fall factor.</p></li><li><p>Knowledge of how suspension trauma develops and its main therapeutic measures.</p></li><li><p>Use of the available means of communication, as well as the terminology used as standard emergency language.</p></li></ol>$t$ else syllabus_en end
where slug = 'resgate-tecnico-em-altura-operacional';

-- resgate-tecnico-industrial-em-altura-e-ou-em-espaco-confinado-operacional
update public.courses set
  name_en = case when name_en = '' then $t$Industrial Technical Rescue at Height and/or in Confined Spaces - Operational$t$ else name_en end,
  syllabus_en = case when syllabus_en = '' then $t$<ol><li><p>Vertical victim movement techniques using pre-assembled, pre-engineered or automatic rescue and evacuation systems.</p></li><li><p>Vertical victim movement techniques at height or in confined spaces using simple mechanical advantage systems.</p></li><li><p>Basic stretcher handling techniques: vertical, horizontal and on the ground.</p></li><li><p>Basic rope progression techniques: ascent and descent (NBR 16710).</p></li><li><p>Technical factors affecting the efficiency of a rope rescue in a confined space, such as performance, speed, reach, duration, weather conditions, environmental conditions of the confined space and rescuer characteristics.</p></li><li><p>Techniques for using respiratory protective equipment in rescue.</p></li><li><p>Assembly and operation of simple mechanical advantage systems (block).</p></li><li><p>Pre-use and periodic inspections of the individual and collective rescue equipment used.</p></li><li><p>Identification of operational readiness or damage conditions.</p></li><li><p>Wear criteria for rejecting equipment that has failed inspection, according to the manufacturers' guidance.</p></li><li><p>Methods for cleaning, storing and transporting rescue equipment.</p></li><li><p>Concept of the impact force generated by arresting a fall from height.</p></li><li><p>Concept of fall factor.</p></li><li><p>Knowledge of how suspension trauma develops and its main therapeutic measures.</p></li><li><p>Use of the available means of communication, as well as the terminology used as standard emergency language.</p></li></ol>$t$ else syllabus_en end,
  technical_reference_en = case when technical_reference_en = '' then $t$NR-07, NR-33, NR-34, NR-35; NBR-15595 and NBR-16710-1: 2020$t$ else technical_reference_en end
where slug = 'resgate-tecnico-industrial-em-altura-e-ou-em-espaco-confinado-operacional';

-- tecnicas-cozinheiro-offshore
update public.courses set
  name_en = case when name_en = '' then $t$Offshore Cook Techniques$t$ else name_en end,
  syllabus_en = case when syllabus_en = '' then $t$<p>Module 1, General Module for Cooks: chapter 1, maritime hospitality; chapter 2, service excellence; chapter 3, safety, environment and health; chapter 4, basics of food safety and good practices. Module 2 (according to the reference certificate, titled "Mess Steward's Work"; to be reviewed): chapter 1, workplace; chapter 2, routines; chapter 3, specific practices. Theory 130 h, practice 34 h. Technical reference: NR-06, NR-15, NR-17, NR-23, NR-25, NR-30, NR-32, NR-34, NR-36, NR-37; NBR 14725 (SDS); NORMAM-01/DPC; NORMAM-27; ISO 9001; ISO 14001; ABNT NBR ISO 22000; OHSAS 18001; RDC Resolution nº 216 (Anvisa).</p>$t$ else syllabus_en end,
  technical_reference_en = case when technical_reference_en = '' then $t$NR 06, NR 15, NR 17, NR 23, NR 25, NR 30, NR 32, NR 34, NR 36, NR 37 - NBR 14725 – Safety data sheet for chemical products – FISPQ (SDS) NORMAM - 01/DPC - NORMAM 27 - ISO 9001 - ISO 14001 - ABNT – NBR – ISO 22000 - OHSAS 18001 - RDC Resolution nº 216 - 2017/2004. 3rd ed. Brasília: Anvisa, 2004.$t$ else technical_reference_en end
where slug = 'tecnicas-cozinheiro-offshore';

-- tecnicas-saloneiro-offshore
update public.courses set
  name_en = case when name_en = '' then $t$Offshore Mess Steward Techniques$t$ else name_en end,
  syllabus_en = case when syllabus_en = '' then $t$<p>Module 1, General Module for Mess Stewards:</p><p>chapter 1, maritime hospitality.</p><p>chapter 2, service excellence.</p><p>chapter 3, safety, environment and health.</p><p>chapter 4, basics of food safety and good practices.</p><p>Module 2, Mess Steward's Work:</p><p>chapter 1, workplace.</p><p>chapter 2, routines.</p><p>chapter 3, specific practices.</p>$t$ else syllabus_en end,
  technical_reference_en = case when technical_reference_en = '' then $t$NR 06, NR 15, NR 17, NR 23, NR 25, NR 30, NR 32, NR 34, NR 37 - NBR 14725 – Safety data sheet for chemical products – FISPQ (SDS) NORMAM - 01/DPC - NORMAM 27 - ISO 9001 - ISO 14001 - ABNT – NBR – ISO 22000 - OHSAS 18001 - RDC Resolution nº 216 - 2017/2004. 3rd ed. Brasília: Anvisa, 2004.$t$ else technical_reference_en end
where slug = 'tecnicas-saloneiro-offshore';

-- tecnicas-taifeiro-offshore
update public.courses set
  name_en = case when name_en = '' then $t$Offshore Steward Techniques$t$ else name_en end,
  syllabus_en = case when syllabus_en = '' then $t$<p>Module 1, General Module: professional profiles; service excellence; basics of biosafety; basics of food safety and good practices; HSE (SMS). Module 2, Steward's Work: workplace; routines; specific practices. Theory 32 h, practice 32 h. Technical reference: NR-06, NR-15, NR-17, NR-23, NR-25, NR-30, NR-32, NR-34, NR-37.</p>$t$ else syllabus_en end
where slug = 'tecnicas-taifeiro-offshore';

commit;

-- Conferencia: deve listar 26 linhas com nome em ingles preenchido.
select slug, name_en, length(syllabus_en) as conteudo_en, length(technical_reference_en) as referencia_en from public.courses order by name;
