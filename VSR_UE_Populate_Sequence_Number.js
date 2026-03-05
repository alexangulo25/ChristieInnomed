/**
 * @NApiVersion 2.1
 * @NScriptType UserEventScript
 */

define(['N/search', 'N/log'], (search, log) => {

    const beforeSubmit = (scriptContext) => {
        if (scriptContext.type !== scriptContext.UserEventType.CREATE) return;

        const newRecord = scriptContext.newRecord;
        const recordType = newRecord.type;

        log.debug('Start', 'Record Type: ' + recordType);

        try {
            if (recordType === 'task') {
                handleTaskNumbering(newRecord);
            }
            if (recordType === 'job') {
                handleProjectNumbering(newRecord);
            }
        } catch (e) {
            log.error('Error Populating Sequence Number', e);
        }
    };

    const handleTaskNumbering = (newRecord) => {
        const caseId = newRecord.getValue({ fieldId: 'supportcase' }) || newRecord.getValue({ fieldId: 'case' });
        if (!caseId) return;

        const caseLookup = search.lookupFields({
            type: search.Type.SUPPORT_CASE,
            id: caseId,
            columns: ['casenumber']
        });
        const caseName = caseLookup.casenumber;

        const taskSearch = search.create({
            type: search.Type.TASK,
            filters: [['supportcase', 'anyof', caseId]],
            columns: ['internalid']
        });

        let count = 0;
        try {
            count = taskSearch.runPaged().count;
        } catch (e) {
            const altSearch = search.create({
                type: search.Type.TASK,
                filters: [
                    ['company', 'anyof', newRecord.getValue({ fieldId: 'company' })],
                    'AND', ['title', 'contains', 'CASE']
                ]
            });
            count = altSearch.runPaged().count;
        }

        const sequence = (count + 1).toString().padStart(2, '0');
        const finalValue = `${caseName}-${sequence}`;
        log.debug('Task Field Update', 'Value: ' + finalValue);
        newRecord.setValue({ fieldId: 'custevent_vsr_ci_task_seq_num', value: finalValue });
    };

    const handleProjectNumbering = (newRecord) => {
        const parentId = newRecord.getValue({ fieldId: 'parent' });
        const projectTypeId = newRecord.getValue({ fieldId: 'custentity_nx_project_type' });

        if (!parentId) {
            log.debug('Project Skip', 'No Parent found');
            return; 
        }

        const parentLookup = search.lookupFields({
            type: search.Type.ENTITY,
            id: parentId,
            columns: ['entityid']
        });
        const parentName = parentLookup.entityid;

        let typeName = "";
        if (projectTypeId) {
            const typeLookup = search.lookupFields({
                type: 'customrecord_nx_project_type',
                id: projectTypeId,
                columns: ['name']
            });
            typeName = typeLookup.name || "";
        }

        const isPM = typeName.toUpperCase().includes('PM') || 
                     (newRecord.getValue({ fieldId: 'companyname' }) || "").toUpperCase().includes('PM');
        
        const prefix = isPM ? 'PM' : 'SA';

        const projectSearch = search.create({
            type: search.Type.JOB,
            filters: [
                ['parent', 'anyof', parentId],
                'AND',
                ['custentity_vsr_ci_proj_seq_num', 'startswith', parentName + '-' + prefix]
            ]
        });

        const count = projectSearch.runPaged().count;
        const sequenceNumber = (count + 1).toString().padStart(2, '0');
        const finalValue = `${parentName}-${prefix}${sequenceNumber}`;

        log.debug('Project Field Update', `Final Value: ${finalValue} (Type Detected: ${isPM ? 'PM' : 'SA'})`);

        newRecord.setValue({
            fieldId: 'custentity_vsr_ci_proj_seq_num',
            value: finalValue
        });
    };

    return { beforeSubmit };
});