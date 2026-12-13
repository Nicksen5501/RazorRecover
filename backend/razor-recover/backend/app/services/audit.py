import json

from app.models.audit_log import AuditLog


def log_action(
    db,
    case_id,
    actor,
    action,
    reason=None,
    metadata=None,
    commit=True
):

    log = AuditLog(
        case_id=case_id,
        actor=actor,
        action=action,
        reason=reason,
        metadata_json=json.dumps(
            metadata or {}
        )
    )

    db.add(log)

    if commit:
        db.commit()
        db.refresh(log)
    else:
        db.flush()

    return log