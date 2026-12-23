import pytest
from pydantic import ValidationError


def test_company_state_and_custom_industry():
    from app.schemas.company import CompanyCreate
    data = dict(legal_name='Demo', gstin='33ABCDE1234F1Z5', pan='ABCDE1234F', default_industry='Drone services')
    assert CompanyCreate(**data).state_code == '33'
    assert CompanyCreate(**data, state_code='33').default_industry == 'Drone services'
    with pytest.raises(ValidationError):
        CompanyCreate(**data, state_code='29')
    with pytest.raises(ValidationError):
        CompanyCreate(**{**data, 'gstin':'00ABCDE1234F1Z5'})
