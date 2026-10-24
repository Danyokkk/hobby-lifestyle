import streamlit as st

st.title("Hello user👋")
st.markdown(
    """ 
    This is a place for you to try select :red[your] agent preset and have fun. 


    
    We prepared a few examples for you to get started. Just 
    click on the buttons above and discover what you can do 
    with our software. 
    """
)

if st.button("Send balloons!"):
    st.balloons()
